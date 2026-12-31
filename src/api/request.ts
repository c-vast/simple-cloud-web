import axios, { AxiosError, type AxiosInstance, type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios'
import { ElMessage } from 'element-plus'
import { getAppLocale, i18n } from '@/locales'
import { parseJsonSafely } from '@/utils/safeJson'
import type { ApiResult } from './types'

const t = (key: string, named?: Record<string, unknown>) =>
  named ? i18n.global.t(key, named) : i18n.global.t(key)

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
  // 与 simple-cloud 的 I18nGatewayFilter / I18nConfiguration 对齐：
  // lang 查询参数 > X-Lang 请求头 > Accept-Language，统一透传当前语言标签
  const params = config.params as Record<string, unknown> | undefined
  const lang = typeof params?.lang === 'string' ? params.lang : getAppLocale()
  config.headers['X-Lang'] = lang
  config.params = { lang, ...params }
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
        handleUnauthorized(payload.message || t('api.sessionExpired'))
        return Promise.reject(new Error(payload.message || t('api.sessionExpiredShort')))
      }
      const message = payload.message || t('api.requestFailed', { code: payload.code })
      if (!response.config.silent) {
        ElMessage.error(payload.code === 2004 ? t('api.noAccess', { message }) : message)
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
      handleUnauthorized(message || t('api.sessionExpired'))
      return Promise.reject(new Error(message || t('api.sessionExpiredShort')))
    }
    if (status === 403 || code === 2004) {
      if (!error.config?.silent) ElMessage.error(message || t('api.forbidden'))
    } else if (status === 404) {
      if (!error.config?.silent) ElMessage.error(message || t('api.notFound'))
    } else if (status === 413) {
      if (!error.config?.silent) ElMessage.error(message || t('api.payloadTooLarge'))
    } else if (error.code === 'ECONNABORTED') {
      if (!error.config?.silent) ElMessage.error(t('api.timeout'))
    } else {
      if (!error.config?.silent) ElMessage.error(message || t('api.networkError'))
    }
    return Promise.reject(new Error(message || t('api.requestError')))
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

export function parseContentDisposition(header?: string): string | undefined {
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
    const message = t('api.downloadNoData')
    if (!config.silent) ElMessage.error(message)
    throw new Error(message)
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
      handleUnauthorized(payload.message || t('api.sessionExpired'))
      throw new Error(payload.message || t('api.sessionExpiredShort'))
    }
    const message = payload
      ? payload.message || t('api.downloadFailed', { code: payload.code })
      : t('api.downloadNonFile')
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
