import { i18n } from '@/locales'

export function formatDateTime(value?: string | number | Date | null): string {
  if (value === null || value === undefined || value === '') return '—'
  const normalized = typeof value === 'string' && /^\d{10,13}$/.test(value) ? Number(value) : value
  const date = normalized instanceof Date ? normalized : new Date(normalized)
  if (Number.isNaN(date.getTime())) return String(value)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

/** 将后端 Date（毫秒时间戳或 ISO 字符串）转换为毫秒数，便于日期选择器回填 */
export function parseTimestamp(value?: string | number | Date | null): number | null {
  if (value === null || value === undefined || value === '') return null
  const normalized = typeof value === 'string' && /^\d{10,13}$/.test(value) ? Number(value) : value
  const timestamp = normalized instanceof Date ? normalized.getTime() : new Date(normalized).getTime()
  return Number.isNaN(timestamp) ? null : timestamp
}

export function formatDate(value?: string | number | Date | null): string {
  return formatDateTime(value).slice(0, 10)
}

export function relativeTime(value?: string | number | null): string {
  const t = (key: string, named?: Record<string, unknown>) =>
    named ? i18n.global.t(key, named) : i18n.global.t(key)
  if (value === null || value === undefined || value === '') return t('time.never')
  const normalized = typeof value === 'string' && /^\d{10,13}$/.test(value) ? Number(value) : value
  const timestamp = new Date(normalized).getTime()
  if (Number.isNaN(timestamp)) return String(value)
  const diff = Date.now() - timestamp
  if (diff < 60_000) return t('time.justNow')
  if (diff < 3_600_000) return t('time.minutesAgo', { count: Math.floor(diff / 60_000) })
  if (diff < 86_400_000) return t('time.hoursAgo', { count: Math.floor(diff / 3_600_000) })
  if (diff < 2_592_000_000) return t('time.daysAgo', { count: Math.floor(diff / 86_400_000) })
  return formatDate(value)
}
