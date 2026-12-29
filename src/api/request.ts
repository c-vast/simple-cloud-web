import axios, { AxiosError, type AxiosInstance, type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios'
import { ElMessage } from 'element-plus'
import { parseJsonSafely } from '@/utils/safeJson'
import type { ApiResult } from './types'

declare module 'axios' {
  interface AxiosRequestConfig {
    /** 为 true 时不自动弹出错误提示，由调用方自行处理 */
    silent?: boolean
    /** 为 true 时响应拦截器返回完整 AxiosResponse（文件下载需读取 data 与响应头） */
    rawResponse?: boolean
  }
}

export const ACCESS_TOKEN_KEY = 'simple-cloud-access-token'
export const REFRESH_TOKEN_KEY = 'simple-cloud-refresh-token'

export function getAccessToken(): string {
  return localStorage.getItem(ACCESS_TOKEN_KEY) ?? ''
}

export function getRefreshToken(): string {
  return localStorage.getItem(REFRESH_TOKEN_KEY) ?? ''
}

export function setTokens(accessToken: string, refreshToken?: string) {
  localStorage.setItem(ACCESS_TOKEN_KEY, accessToken)
  if (refreshToken) localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken)
}

export function clearTokens() {
  localStorage.removeItem(ACCESS_TOKEN_KEY)
  localStorage.removeItem(REFRESH_TOKEN_KEY)
}

const service: AxiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 15_000,
  // 不固定 Content-Type：由 axios 按请求体自动设置，避免覆盖 FormData 的 multipart boundary
  transformResponse: [
    (data: unknown) => {
      if (typeof data !== 'string' || !data) return data
      try {
        return parseJsonSafely(data)
      } catch {
        return data
      }
    },
  ],
})

service.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = getAccessToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

const AUTH_CODES = [2001, 2003]
let redirecting = false

function handleUnauthorized(message: string) {
  clearTokens()
  if (redirecting) return
  redirecting = true
  ElMessage.warning(message)
  window.dispatchEvent(new Event('auth:unauthorized'))
  setTimeout(() => { redirecting = false }, 500)
}

function isApiResult(value: unknown): value is ApiResult {
  return Boolean(value && typeof value === 'object' && 'code' in value)
}

service.interceptors.response.use(
  (response) => {
    if (response.config.rawResponse) return response as never
    const payload: unknown = response.data
    if (isApiResult(payload)) {
      // simple-cloud: code=0 表示成功，data 为实际业务数据（可能为 null）
      if (payload.success === true || payload.code === 0) {
        return payload.data as never
      }
      if (AUTH_CODES.includes(payload.code)) {
        handleUnauthorized(payload.message || '登录已过期，请重新登录')
        return Promise.reject(new Error(payload.message || '登录已过期'))
      }
      const message = payload.message || `请求失败（${payload.code}）`
      if (!response.config.silent) {
        ElMessage.error(payload.code === 2004 ? `无权限访问：${message}` : message)
      }
      return Promise.reject(new Error(message))
    }
    return payload as never
  },
  async (error: AxiosError<ApiResult | Blob>) => {
    const status = error.response?.status
    let body: unknown = error.response?.data
    if (body instanceof Blob) {
      try {
        body = parseJsonSafely(await body.text())
      } catch {
        body = undefined
      }
    }
    const data = (body && typeof body === 'object' ? body : {}) as Partial<ApiResult>
    const code = data.code
    const message = data.message

    if (status === 401 || (code !== undefined && AUTH_CODES.includes(code))) {
      handleUnauthorized(message || '登录已过期，请重新登录')
      return Promise.reject(new Error(message || '登录已过期'))
    }
    if (status === 403 || code === 2004) {
      if (!error.config?.silent) ElMessage.error(message || '无权限访问该资源')
    } else if (status === 404) {
      if (!error.config?.silent) ElMessage.error(message || '请求的接口不存在')
    } else if (error.code === 'ECONNABORTED') {
      if (!error.config?.silent) ElMessage.error('请求超时，请稍后重试')
    } else {
      if (!error.config?.silent) ElMessage.error(message || '网络连接异常，请检查网关服务')
    }
    return Promise.reject(new Error(message || '请求失败'))
  },
)

export function request<T>(config: AxiosRequestConfig): Promise<T> {
  return service.request(config) as Promise<T>
}

/** 构造 x-www-form-urlencoded 请求体，用于 @RequestParam 接口 */
export function toFormParams<T extends object>(params: T): URLSearchParams {
  const form = new URLSearchParams()
  Object.entries(params as Record<string, unknown>).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') form.append(key, String(value))
  })
  return form
}

export interface DownloadOptions extends AxiosRequestConfig {
  /** 响应头缺失 Content-Disposition 时的兜底文件名 */
  fileName?: string
}

function parseContentDisposition(header?: string): string | undefined {
  if (!header) return undefined
  const utf8 = /filename\*=utf-8''([^;]+)/i.exec(header)
  if (utf8?.[1]) {
    try {
      return decodeURIComponent(utf8[1])
    } catch {
      return utf8[1]
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(header)
  return plain?.[1]
}

/** 下载后端导出的 Excel 等二进制文件，复用鉴权令牌与统一错误处理 */
export async function downloadFile(config: DownloadOptions): Promise<void> {
  const { fileName, ...requestConfig } = config
  const response = await service.request<Blob>({
    ...requestConfig,
    responseType: 'blob',
    rawResponse: true,
  })
  const blob = response.data
  if (!(blob instanceof Blob)) {
    if (!config.silent) ElMessage.error('下载失败：服务端未返回文件数据')
    throw new Error('下载失败：服务端未返回文件数据')
  }
  if (blob.type.includes('application/json')) {
    let payload: ApiResult | undefined
    try {
      const parsed: unknown = parseJsonSafely(await blob.text())
      if (isApiResult(parsed)) payload = parsed
    } catch {
      // 响应体不是合法 JSON，按下载失败处理
    }
    if (payload && AUTH_CODES.includes(payload.code)) {
      handleUnauthorized(payload.message || '登录已过期，请重新登录')
      throw new Error(payload.message || '登录已过期')
    }
    const message = payload
      ? payload.message || `下载失败（${payload.code}）`
      : '下载失败：服务端返回了非文件数据'
    if (!config.silent) ElMessage.error(message)
    throw new Error(message)
  }
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName || parseContentDisposition(response.headers['content-disposition']) || 'download.xlsx'
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default service
