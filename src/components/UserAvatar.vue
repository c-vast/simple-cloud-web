<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { userApi, type LongId } from '@/api'

const props = withDefaults(
  defineProps<{
    userId?: LongId | null
    avatarUrl?: string | null
    avatarFileId?: LongId | null
    name?: string
    size?: number
  }>(),
  { size: 32 },
)

/** 兼容 avatarUrl 未显式传入 userId / fileId 的场景（如列表仅返回 avatarUrl） */
const targetUserId = computed<LongId | null>(
  () => props.userId ?? (/\/avatar\/([^/?#]+)/.exec(props.avatarUrl ?? '')?.[1] ?? null),
)
const targetFileId = computed<LongId | null>(
  () => props.avatarFileId ?? (/[?&]fileId=([^&#]+)/.exec(props.avatarUrl ?? '')?.[1] ?? null),
)
const cacheKey = computed(() => `${targetUserId.value ?? ''}|${targetFileId.value ?? ''}|${props.avatarUrl ?? ''}`)
const initial = computed(() => (props.name || '?').trim().slice(0, 1).toUpperCase())

const imageUrl = ref<string | null>(null)
let controller: AbortController | null = null

function revoke() {
  if (imageUrl.value) {
    URL.revokeObjectURL(imageUrl.value)
    imageUrl.value = null
  }
}

async function loadAvatar() {
  controller?.abort()
  revoke()
  if (targetUserId.value === null || targetUserId.value === '') return
  const current = new AbortController()
  controller = current
  try {
    // /users/user/avatar/{userId} 需登录态，不能直接作为 img src，使用 axios 透传 Authorization
    const response = await userApi.getAvatar(targetUserId.value, targetFileId.value, { signal: current.signal })
    const blob = response.data
    if (current !== controller) return
    if (!(blob instanceof Blob) || !blob.type.startsWith('image/')) return
    imageUrl.value = URL.createObjectURL(blob)
  } catch {
    if (!current.signal.aborted) revoke()
  }
}

watch(cacheKey, loadAvatar, { immediate: true })
onUnmounted(() => {
  controller?.abort()
  revoke()
})
</script>

<template>
  <span
    class="user-avatar"
    :style="{ width: `${size}px`, height: `${size}px`, fontSize: `${Math.max(11, Math.round(size * 0.42))}px` }"
  >
    <img v-if="imageUrl" :src="imageUrl" alt="avatar" @error="revoke">
    <span v-else>{{ initial }}</span>
  </span>
</template>

<style scoped>
.user-avatar {
  display: inline-grid;
  place-items: center;
  border-radius: 50%;
  overflow: hidden;
  flex-shrink: 0;
  background: linear-gradient(135deg, #3b6ef6, #7aa2fa);
  color: #fff;
  font-weight: 600;
  line-height: 1;
  user-select: none;
}

.user-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
</style>
