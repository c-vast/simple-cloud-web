import { i18n } from '@/locales'

export function formatDateTime(value?: string | Date | null): string {
  if (!value) return '—'
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

export function formatDate(value?: string | Date | null): string {
  return formatDateTime(value).slice(0, 10)
}

export function relativeTime(value?: string | null): string {
  const t = (key: string, named?: Record<string, unknown>) =>
    named ? i18n.global.t(key, named) : i18n.global.t(key)
  if (!value) return t('time.never')
  const timestamp = new Date(value).getTime()
  if (Number.isNaN(timestamp)) return value
  const diff = Date.now() - timestamp
  if (diff < 60_000) return t('time.justNow')
  if (diff < 3_600_000) return t('time.minutesAgo', { count: Math.floor(diff / 60_000) })
  if (diff < 86_400_000) return t('time.hoursAgo', { count: Math.floor(diff / 3_600_000) })
  if (diff < 2_592_000_000) return t('time.daysAgo', { count: Math.floor(diff / 86_400_000) })
  return formatDate(value)
}
