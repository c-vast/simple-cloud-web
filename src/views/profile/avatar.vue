<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage, ElMessageBox } from 'element-plus'
import UserAvatar from '@/components/UserAvatar.vue'
import { useUserStore } from '@/stores/user'

const { t } = useI18n()
const userStore = useUserStore()
const uploading = ref(false)
const deleting = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)

/** 与后端 user.avatar.max-size（默认 2MB）及 MIME 白名单保持一致 */
const MAX_AVATAR_SIZE = 2 * 1024 * 1024
const ALLOWED_CONTENT_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/bmp']

const hasAvatar = computed(() => Boolean(userStore.avatarFileId || userStore.avatarUrl))

function selectFile() {
  fileInput.value?.click()
}

async function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  if (!file.size) {
    ElMessage.error(t('avatar.emptyFile'))
    return
  }
  if (!ALLOWED_CONTENT_TYPES.includes(file.type)) {
    ElMessage.error(t('avatar.invalidType'))
    return
  }
  if (file.size > MAX_AVATAR_SIZE) {
    ElMessage.error(t('avatar.tooLarge', { max: MAX_AVATAR_SIZE / 1024 / 1024 }))
    return
  }
  uploading.value = true
  try {
    await userStore.uploadAvatar(file)
    ElMessage.success(t('avatar.uploadSuccess'))
  } catch {
    // 请求拦截器已统一提示错误（含 413 上传超限）
  } finally {
    uploading.value = false
  }
}

async function handleDelete() {
  try {
    await ElMessageBox.confirm(t('avatar.deleteConfirm'), t('avatar.deleteTitle'), {
      confirmButtonText: t('common.confirm'),
      cancelButtonText: t('common.cancel'),
      type: 'warning',
    })
  } catch {
    return
  }
  deleting.value = true
  try {
    await userStore.deleteAvatar()
    ElMessage.success(t('avatar.deleteSuccess'))
  } catch {
    // 请求拦截器已统一提示错误
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">{{ t('route.avatar') }}</h1>
        <p class="page-desc">{{ t('avatar.desc') }}</p>
      </div>
    </div>

    <div class="avatar-layout">
      <div class="page-card main-card">
        <div class="avatar-preview">
          <UserAvatar
            :user-id="userStore.userId"
            :avatar-url="userStore.avatarUrl"
            :avatar-file-id="userStore.avatarFileId"
            :name="userStore.nickname"
            :size="96"
          />
        </div>
        <div class="avatar-actions">
          <input
            ref="fileInput"
            type="file"
            accept="image/png,image/jpeg,image/gif,image/webp,image/bmp"
            class="hidden-input"
            @change="handleFileChange"
          >
          <el-button type="primary" :icon="'Upload'" :loading="uploading" @click="selectFile">
            {{ hasAvatar ? t('avatar.change') : t('avatar.upload') }}
          </el-button>
          <el-button v-if="hasAvatar" type="danger" plain :icon="'Delete'" :loading="deleting" @click="handleDelete">
            {{ t('avatar.delete') }}
          </el-button>
        </div>
        <div class="avatar-hint">{{ t('avatar.hint') }}</div>
      </div>

      <div class="page-card info-card">
        <h3><el-icon><UserInfo /></el-icon> {{ t('avatar.accountInfo') }}</h3>
        <div class="account-meta">
          <div><span>{{ t('avatar.account') }}</span><strong>{{ userStore.username }}</strong></div>
          <div><span>{{ t('avatar.nickname') }}</span><strong>{{ userStore.userInfo?.nickname || t('common.none') }}</strong></div>
          <div><span>{{ t('avatar.roles') }}</span><strong>{{ userStore.roles.join('、') || t('common.none') }}</strong></div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.avatar-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) minmax(260px, 1fr);
  gap: 16px;
  align-items: start;
}

.main-card,
.info-card {
  padding: 24px;
}

.avatar-preview {
  display: flex;
  justify-content: center;
  padding: 12px 0 20px;
}

.avatar-actions {
  display: flex;
  justify-content: center;
  gap: 10px;
  flex-wrap: wrap;
}

.hidden-input {
  display: none;
}

.avatar-hint {
  margin-top: 18px;
  padding-top: 14px;
  border-top: 1px solid var(--app-border);
  font-size: 12px;
  line-height: 1.7;
  color: var(--app-muted);
}

.info-card h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 14px;
  font-size: 15px;
  color: #1f2937;
}

.info-card h3 .el-icon {
  color: var(--el-color-primary);
}

.account-meta {
  display: grid;
  gap: 10px;
}

.account-meta div {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
}

.account-meta span {
  color: var(--app-muted);
}

@media (max-width: 860px) {
  .avatar-layout {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 520px) {
  .main-card,
  .info-card {
    padding: 16px;
  }
}
</style>
