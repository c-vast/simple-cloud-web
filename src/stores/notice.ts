import { defineStore } from 'pinia'
import { ref } from 'vue'
import { ElNotification } from 'element-plus'
import { noticeApi, type NoticeMyItemDTO, type NoticeRealtimeEventDTO } from '@/api'
import { getAccessToken } from '@/api/request'
import { getAppLocale, i18n } from '@/locales'

const POLL_INTERVAL_MS = 60_000
const MAX_RECONNECT_MS = 30_000

/** 未读数、最近公告与 SSE 实时推送连接（GET notice/my/stream） */
export const useNoticeStore = defineStore('notice', () => {
  const unreadCount = ref(0)
  const recent = ref<NoticeMyItemDTO[]>([])
  const connected = ref(false)
  const lastEvent = ref<NoticeRealtimeEventDTO | null>(null)

  let started = false
  let controller: AbortController | null = null
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null
  let pollTimer: ReturnType<typeof setInterval> | null = null
  let retryDelay = 3000

  async function refreshUnreadCount() {
    try {
      unreadCount.value = Number(await noticeApi.unreadCount(true)) || 0
    } catch {
      // 后台静默刷新，避免影响用户当前操作
    }
  }

  async function refreshRecent() {
    try {
      const res = await noticeApi.myList({ page: 1, size: 5 }, true)
      recent.value = res.records ?? []
    } catch {
      // 后台静默刷新
    }
  }

  async function refreshAll() {
    await Promise.all([refreshUnreadCount(), refreshRecent()])
  }

  function handleSseFrame(frame: string) {
    let eventName = 'message'
    const dataLines: string[] = []
    for (const line of frame.split('\n')) {
      if (!line || line.startsWith(':')) continue
      const colon = line.indexOf(':')
      const field = colon === -1 ? line : line.slice(0, colon)
      const value = colon === -1 ? '' : line.slice(colon + 1).trimStart()
      if (field === 'event') eventName = value
      else if (field === 'data') dataLines.push(value)
    }
    if (!dataLines.length) return

    if (eventName === 'CONNECTED') {
      void refreshAll()
      return
    }

    let payload: NoticeRealtimeEventDTO
    try {
      payload = JSON.parse(dataLines.join('\n')) as NoticeRealtimeEventDTO
    } catch {
      return
    }
    lastEvent.value = payload
    void refreshAll()

    const t = (key: string) => i18n.global.t(key)
    const message = payload.title || payload.summary || ''
    if (eventName === 'PUSH') {
      ElNotification.info({ title: t('notice.realtimePush'), message, duration: 4500 })
    } else if (eventName === 'REVOKE') {
      ElNotification.warning({ title: t('notice.realtimeRevoke'), message, duration: 4500 })
    }
  }

  async function connect() {
    if (!started || !getAccessToken()) return
    controller?.abort()
    const current = new AbortController()
    controller = current
    try {
      const response = await fetch(`${noticeApi.streamUrl()}?lang=${encodeURIComponent(getAppLocale())}`, {
        headers: {
          Authorization: `Bearer ${getAccessToken()}`,
          Accept: 'text/event-stream',
          'X-Lang': getAppLocale(),
        },
        signal: current.signal,
        cache: 'no-store',
      })
      if (!response.ok || !response.body) throw new Error(`SSE ${response.status}`)
      connected.value = true
      retryDelay = 3000

      const reader = response.body.getReader()
      const decoder = new TextDecoder('utf-8')
      let buffer = ''
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n')
        let boundary = buffer.indexOf('\n\n')
        while (boundary !== -1) {
          const frame = buffer.slice(0, boundary)
          buffer = buffer.slice(boundary + 2)
          handleSseFrame(frame)
          boundary = buffer.indexOf('\n\n')
        }
      }
    } catch {
      // 连接中断后自动重连
    } finally {
      if (controller === current) {
        controller = null
        connected.value = false
        if (started) scheduleReconnect()
      }
    }
  }

  function scheduleReconnect() {
    if (reconnectTimer) clearTimeout(reconnectTimer)
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null
      void connect()
    }, retryDelay)
    retryDelay = Math.min(retryDelay * 2, MAX_RECONNECT_MS)
  }

  function start() {
    if (started || !getAccessToken()) return
    started = true
    void refreshAll()
    void connect()
    pollTimer = setInterval(() => {
      if (started) void refreshUnreadCount()
    }, POLL_INTERVAL_MS)
  }

  function stop() {
    started = false
    if (reconnectTimer) clearTimeout(reconnectTimer)
    if (pollTimer) clearInterval(pollTimer)
    reconnectTimer = null
    pollTimer = null
    controller?.abort()
    controller = null
    connected.value = false
    unreadCount.value = 0
    recent.value = []
    lastEvent.value = null
  }

  async function markRead(announcementId: string | number) {
    await noticeApi.markRead(announcementId)
    await refreshAll()
  }

  async function markAllRead() {
    const count = await noticeApi.markAllRead()
    await refreshAll()
    return count
  }

  return {
    unreadCount,
    recent,
    connected,
    lastEvent,
    start,
    stop,
    refreshAll,
    refreshUnreadCount,
    markRead,
    markAllRead,
  }
})
