import axios from 'axios'
import { fileApi, parseContentDisposition, type FileInfoDTO, type LongId } from '@/api'
import { i18n } from '@/locales'

const t = (key: string, named?: Record<string, unknown>) =>
  named ? i18n.global.t(key, named) : i18n.global.t(key)

/** 小于该阈值使用单次直传，超过则使用分片断点续传（后端默认分片 10MB） */
export const DIRECT_UPLOAD_THRESHOLD = 10 * 1024 * 1024
/** Range 断点下载分片大小 */
export const DOWNLOAD_CHUNK_SIZE = 2 * 1024 * 1024
const PART_RETRY_TIMES = 2

export type TransferStatus = 'uploading' | 'downloading' | 'paused' | 'completed' | 'failed' | 'canceled'

export interface UploadProgress {
  status: TransferStatus
  uploadedBytes: number
  totalBytes: number
  percent: number
  uploadedParts: number
  partCount: number
  currentPart?: number
  mode: 'direct' | 'chunked'
  message?: string
}

export interface UploadTaskOptions {
  file: File
  /** 强制分片上传（即使文件小于阈值） */
  forceChunked?: boolean
  /** 直传阈值，默认 10MB */
  threshold?: number
  onProgress: (progress: UploadProgress) => void
  onSuccess: (info: FileInfoDTO) => void
  /** 复用服务端未过期会话时触发 */
  onResumed?: (uploadedParts: number) => void
  onError?: (message: string) => void
}

export interface DownloadProgress {
  status: TransferStatus
  downloadedBytes: number
  totalBytes: number
  percent: number
  message?: string
}

export interface DownloadTaskOptions {
  fileId: LongId
  fileName: string
  fileSize?: number
  contentType?: string | null
  /** Range 分片大小，默认 2MB */
  chunkSize?: number
  onProgress: (progress: DownloadProgress) => void
  onSuccess?: (fileName: string) => void
  onError?: (message: string) => void
}

export function formatFileSize(bytes?: number | null): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes)) return '—'
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes / 1024
  let index = 0
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024
    index++
  }
  return `${value.toFixed(value >= 100 ? 0 : 1)} ${units[index]}`
}

export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function resolveError(error: unknown, fallback: string): string {
  if (axios.isCancel(error)) return fallback
  if (error instanceof Error && error.message) return error.message
  return fallback
}

/** 单文件上传任务：小文件直传；大文件按服务端 partSize 分片并支持暂停、续传、取消 */
export class UploadTask {
  readonly file: File
  readonly forceChunked: boolean
  readonly threshold: number

  private readonly onProgress: (progress: UploadProgress) => void
  private readonly onSuccess: (info: FileInfoDTO) => void
  private readonly onResumed?: (uploadedParts: number) => void
  private readonly onError?: (message: string) => void

  private controller: AbortController | null = null
  private paused = false
  private canceled = false
  private running = false

  private mode: 'direct' | 'chunked' = 'direct'
  private directLoaded = 0
  private uploadId = ''
  private partSize = 0
  private partCount = 0
  private completedParts = new Set<number>()
  private currentPart = 0
  private currentPartLoaded = 0

  constructor(options: UploadTaskOptions) {
    this.file = options.file
    this.forceChunked = options.forceChunked ?? false
    this.threshold = options.threshold ?? DIRECT_UPLOAD_THRESHOLD
    this.onProgress = options.onProgress
    this.onSuccess = options.onSuccess
    this.onResumed = options.onResumed
    this.onError = options.onError
  }

  private partBytes(partNumber: number): number {
    const partSize = Number(this.partSize)
    const start = (partNumber - 1) * partSize
    return Math.max(0, Math.min(start + partSize, this.file.size) - start)
  }

  /** 服务端返回的 partSize/partCount 必须是有效数字，避免字符串拼接导致切片越界 */
  private applyUploadMeta(partSize: number, partCount: number): void {
    const size = Number(partSize)
    const count = Number(partCount)
    if (!Number.isFinite(size) || size <= 0 || !Number.isInteger(count) || count <= 0) {
      throw new Error(t('file.invalidPartMeta'))
    }
    this.partSize = size
    this.partCount = count
  }

  private emit(status: TransferStatus, message?: string): void {
    let uploadedBytes: number
    if (this.mode === 'direct') {
      uploadedBytes = status === 'completed' ? this.file.size : this.directLoaded
    } else {
      let completedBytes = 0
      this.completedParts.forEach((partNumber) => {
        completedBytes += this.partBytes(partNumber)
      })
      uploadedBytes = completedBytes + (status === 'uploading' ? this.currentPartLoaded : 0)
    }
    const totalBytes = this.file.size
    this.onProgress({
      status,
      uploadedBytes: Math.min(uploadedBytes, totalBytes),
      totalBytes,
      percent: totalBytes > 0 ? Math.min(100, Math.round((uploadedBytes / totalBytes) * 100)) : 0,
      uploadedParts: this.completedParts.size,
      partCount: this.partCount,
      currentPart: this.currentPart,
      mode: this.mode,
      message,
    })
  }

  async start(): Promise<void> {
    if (this.running || this.canceled) return
    this.running = true
    this.paused = false
    this.controller = new AbortController()
    try {
      if (this.file.size <= 0) throw new Error(t('file.emptyFile'))
      this.mode = this.forceChunked || this.file.size > this.threshold ? 'chunked' : 'direct'
      this.emit('uploading')
      if (this.mode === 'direct') {
        await this.uploadDirect()
      } else {
        await this.uploadChunked()
      }
    } catch (error) {
      if (this.canceled) {
        this.emit('canceled')
      } else if (this.paused) {
        this.emit('paused')
      } else {
        const message = resolveError(error, t('file.uploadFailed', { name: this.file.name }))
        this.emit('failed', message)
        this.onError?.(message)
      }
    } finally {
      this.running = false
      this.controller = null
    }
  }

  private async uploadDirect(): Promise<void> {
    const info = await fileApi.upload(this.file, {
      signal: this.controller?.signal,
      onUploadProgress: (event) => {
        this.directLoaded = event.loaded
        this.emit('uploading')
      },
    })
    this.directLoaded = this.file.size
    this.emit('completed')
    this.onSuccess(info)
  }

  private async uploadChunked(): Promise<void> {
    if (!this.uploadId) {
      const init = await fileApi.initUpload(
        {
          fileName: this.file.name,
          fileSize: this.file.size,
          contentType: this.file.type || 'application/octet-stream',
        },
        { signal: this.controller?.signal },
      )
      this.uploadId = init.uploadId
      this.applyUploadMeta(init.partSize, init.partCount)
      this.completedParts = new Set(init.uploadedParts || [])
      this.emit('uploading')
      if (init.resumed && this.completedParts.size > 0) {
        this.onResumed?.(this.completedParts.size)
      }
    } else {
      // 已有会话时向服务端查询已上传分片，跳过已完成分片
      const status = await fileApi.getUploadStatus(this.uploadId, { signal: this.controller?.signal })
      if (status.status && status.status !== 'UPLOADING') {
        // 会话已过期/已取消/已完成，继续复用会上传失败，重新初始化会话
        this.uploadId = ''
        this.completedParts = new Set()
        await this.uploadChunked()
        return
      }
      this.uploadId = status.uploadId || this.uploadId
      this.applyUploadMeta(status.partSize, status.partCount)
      this.completedParts = new Set(status.uploadedParts || [])
      this.emit('uploading')
    }

    if (this.completedParts.size >= this.partCount) {
      await this.complete()
      return
    }

    for (let partNumber = 1; partNumber <= this.partCount; partNumber++) {
      if (this.paused || this.canceled) return
      if (this.completedParts.has(partNumber)) continue
      await this.uploadPartWithRetry(partNumber)
    }
    await this.complete()
  }

  private async uploadPartWithRetry(partNumber: number): Promise<void> {
    const partSize = Number(this.partSize)
    const start = (partNumber - 1) * partSize
    const end = Math.min(start + partSize, this.file.size)
    // 分片严格按服务端 partSize 切分，最后一片为剩余字节，不得发送整文件剩余内容
    const blob = this.file.slice(start, end, 'application/octet-stream')
    this.currentPart = partNumber
    for (let attempt = 0; attempt <= PART_RETRY_TIMES; attempt++) {
      if (this.paused || this.canceled) return
      this.controller = new AbortController()
      try {
        await fileApi.uploadPart(this.uploadId, partNumber, blob, {
          signal: this.controller.signal,
          onUploadProgress: (event) => {
            this.currentPartLoaded = event.loaded
            this.emit('uploading')
          },
        })
        this.completedParts.add(partNumber)
        this.currentPartLoaded = 0
        this.emit('uploading')
        return
      } catch (error) {
        this.currentPartLoaded = 0
        if (this.paused || this.canceled) return
        // 413 是单次请求超限，重试不会成功，直接透出服务端提示
        if (axios.isAxiosError(error) && error.response?.status === 413) throw error
        if (attempt === PART_RETRY_TIMES) throw error
        await sleep(400 * (attempt + 1))
      }
    }
  }

  private async complete(): Promise<void> {
    const info = await fileApi.completeUpload(this.uploadId, { signal: this.controller?.signal })
    this.emit('completed')
    this.onSuccess(info)
  }

  pause(): void {
    if (this.paused || !this.running) return
    this.paused = true
    this.controller?.abort()
    this.emit('paused')
  }

  resume(): void {
    if (this.paused) void this.start()
  }

  cancel(): void {
    this.canceled = true
    this.paused = false
    this.controller?.abort()
    if (this.uploadId) {
      void fileApi.abortUpload(this.uploadId).catch(() => {})
      this.uploadId = ''
    }
    this.emit('canceled')
  }
}

/** 单文件 Range 断点下载任务：按块请求 bytes=start-end，支持暂停、续传、取消 */
export class DownloadTask {
  readonly fileId: LongId
  readonly fileName: string

  private readonly contentType: string
  private readonly chunkSize: number
  private readonly onProgress: (progress: DownloadProgress) => void
  private readonly onSuccess?: (fileName: string) => void
  private readonly onError?: (message: string) => void

  private controller: AbortController | null = null
  private paused = false
  private canceled = false
  private running = false

  private chunks: Blob[] = []
  private downloadedBytes = 0
  private totalBytes: number
  private resolvedFileName: string

  constructor(options: DownloadTaskOptions) {
    this.fileId = options.fileId
    this.fileName = options.fileName
    this.contentType = options.contentType || 'application/octet-stream'
    this.chunkSize = options.chunkSize ?? DOWNLOAD_CHUNK_SIZE
    this.totalBytes = options.fileSize ?? 0
    this.resolvedFileName = options.fileName
    this.onProgress = options.onProgress
    this.onSuccess = options.onSuccess
    this.onError = options.onError
  }

  private emit(status: TransferStatus, message?: string): void {
    this.onProgress({
      status,
      downloadedBytes: this.downloadedBytes,
      totalBytes: this.totalBytes,
      percent: this.totalBytes > 0
        ? Math.min(100, Math.round((this.downloadedBytes / this.totalBytes) * 100))
        : 0,
      message,
    })
  }

  async start(): Promise<void> {
    if (this.running || this.canceled) return
    this.running = true
    this.paused = false
    this.controller = new AbortController()
    try {
      this.emit('downloading')
      while (this.downloadedBytes < this.totalBytes || this.totalBytes === 0) {
        if (this.paused || this.canceled) return
        const start = this.downloadedBytes
        const end = this.totalBytes > 0
          ? Math.min(start + this.chunkSize - 1, this.totalBytes - 1)
          : undefined
        const range = this.totalBytes > 0 ? `bytes=${start}-${end}` : undefined
        const response = await fileApi.download(this.fileId, range, {
          signal: this.controller.signal,
        })
        const blob = response.data
        if (!(blob instanceof Blob)) throw new Error(t('file.downloadNoData'))
        const disposition = parseContentDisposition(response.headers['content-disposition'])
        if (disposition) this.resolvedFileName = disposition

        const contentRange = String(response.headers['content-range'] || '')
        const totalMatch = /\/(\d+)$/.exec(contentRange)
        if (totalMatch?.[1]) this.totalBytes = Number(totalMatch[1])
        else if (this.totalBytes === 0) this.totalBytes = blob.size

        if (response.status === 200) {
          // 服务端未返回 206（忽略 Range），用全量响应替换缓存
          this.chunks = [blob]
          this.downloadedBytes = blob.size
        } else {
          this.chunks.push(blob)
          this.downloadedBytes += blob.size
        }
        this.emit('downloading')
        if (blob.size === 0) break
      }
      if (this.paused || this.canceled) return
      saveBlob(new Blob(this.chunks, { type: this.contentType }), this.resolvedFileName)
      this.emit('completed')
      this.onSuccess?.(this.resolvedFileName)
    } catch (error) {
      if (this.canceled) {
        this.emit('canceled')
      } else if (this.paused) {
        this.emit('paused')
      } else {
        const message = axios.isAxiosError(error) && error.response?.status === 416
          ? t('file.rangeNotSatisfiable')
          : resolveError(error, t('file.downloadFailed', { name: this.fileName }))
        this.emit('failed', message)
        this.onError?.(message)
      }
    } finally {
      this.running = false
      this.controller = null
    }
  }

  pause(): void {
    if (this.paused || !this.running) return
    this.paused = true
    this.controller?.abort()
    this.emit('paused')
  }

  resume(): void {
    if (this.paused) void this.start()
  }

  cancel(): void {
    this.canceled = true
    this.paused = false
    this.controller?.abort()
    this.chunks = []
    this.downloadedBytes = 0
    this.emit('canceled')
  }
}
