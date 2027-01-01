<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import { deptApi, roleApi, type SysDeptDTO, type SysRoleDTO } from '@/api'
import UserAvatar from '@/components/UserAvatar.vue'
import { useAppStore } from '@/stores/app'
import { useUserStore } from '@/stores/user'
import { buildDeptNameMap } from '@/utils/dept'
import { formatDateTime } from '@/utils/format'

const { t } = useI18n()
const appStore = useAppStore()
const userStore = useUserStore()

const detail = computed(() => userStore.userInfo)
const deptTree = ref<SysDeptDTO[]>([])
const roleOptions = ref<SysRoleDTO[]>([])
const deptNameMap = computed(() => buildDeptNameMap(deptTree.value))
const roleNameMap = computed(() => new Map(roleOptions.value.map((role) => [role.roleCode, role.roleName])))

const deptName = computed(() => {
  const deptId = detail.value?.deptId
  if (deptId === null || deptId === undefined || deptId === '') return t('common.none')
  return deptNameMap.value.get(String(deptId)) ?? t('user.deptFallback', { id: deptId })
})

const roleText = computed(() => {
  const codes = userStore.roles
  if (!codes.length) return t('common.none')
  return codes.map((code) => roleNameMap.value.get(code) ?? code).join('、')
})

const permissionText = computed(() => {
  if (userStore.isSuperAdmin) return t('profile.superAdmin')
  return String(userStore.permissions.length)
})

onMounted(() => {
  if (userStore.hasPermission('system:dept:list')) {
    void deptApi.listTree().then((res) => { deptTree.value = res ?? [] }).catch(() => { deptTree.value = [] })
  }
  if (userStore.hasPermission('system:role:list')) {
    void roleApi.listAll().then((res) => { roleOptions.value = res ?? [] }).catch(() => { roleOptions.value = [] })
  }
})

// ---- 个人头像 ----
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

// ---- 修改密码 ----
const formRef = ref<FormInstance>()
const loading = ref(false)

const form = reactive({
  oldPassword: '',
  newPassword: '',
  confirmPassword: '',
})

const rules = computed<FormRules>(() => ({
  oldPassword: [{ required: true, message: t('profile.oldPasswordRequired'), trigger: 'blur' }],
  newPassword: [
    { required: true, message: t('profile.newPasswordRequired'), trigger: 'blur' },
    { min: 6, message: t('profile.newPasswordMin'), trigger: 'blur' },
    {
      validator: (_rule, value: string, callback) => {
        if (!value) return callback()
        if (!/[a-zA-Z]/.test(value) || !/\d/.test(value)) {
          callback(new Error(t('profile.newPasswordFormat')))
        } else {
          callback()
        }
      },
      trigger: 'blur',
    },
  ],
  confirmPassword: [
    { required: true, message: t('profile.confirmPasswordRequired'), trigger: 'blur' },
    {
      validator: (_rule, value: string, callback) => {
        if (value !== form.newPassword) callback(new Error(t('profile.passwordMismatch')))
        else callback()
      },
      trigger: 'blur',
    },
  ],
}))

const strength = computed(() => {
  const pwd = form.newPassword
  if (!pwd) return 0
  let score = 1
  if (pwd.length >= 8) score++
  if (/[a-zA-Z]/.test(pwd) && /\d/.test(pwd)) score++
  if (/[^a-zA-Z0-9]/.test(pwd)) score++
  return Math.min(4, score)
})

const strengthText = computed(() => ['', t('profile.weak'), t('profile.medium'), t('profile.strong'), t('profile.veryStrong')][strength.value] ?? '')
const strengthColor = computed(() => ['', '#ef4444', '#f59e0b', '#3b82f6', '#16a34a'][strength.value] ?? '')

async function handleSubmit() {
  if (!formRef.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return

  loading.value = true
  try {
    await userStore.changePassword({
      oldPassword: form.oldPassword,
      newPassword: form.newPassword,
    })
    ElMessage.success(t('profile.success'))
    formRef.value.resetFields()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('profile.failed'))
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">{{ t('route.profile') }}</h1>
        <p class="page-desc">{{ t('profile.desc') }}</p>
      </div>
    </div>

    <div class="profile-layout">
      <div class="profile-main">
        <div class="page-card section-card">
          <h2 class="section-title"><el-icon><UserInfo /></el-icon> {{ t('profile.basicInfo') }}</h2>

          <div class="profile-head">
            <UserAvatar
              :user-id="userStore.userId"
              :avatar-url="userStore.avatarUrl"
              :avatar-file-id="userStore.avatarFileId"
              :name="userStore.nickname"
              :size="88"
            />
            <div class="profile-head-info">
              <div class="profile-name">{{ userStore.nickname }}</div>
              <div class="profile-sub">
                <span>@{{ userStore.username }}</span>
                <el-tag v-if="detail?.enable === 1" size="small" type="success" effect="light">
                  {{ t('common.enabled') }}
                </el-tag>
                <el-tag v-else size="small" type="info" effect="light">{{ t('common.disabled') }}</el-tag>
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
            </div>
          </div>
          <div class="avatar-hint">{{ t('avatar.hint') }}</div>

          <el-descriptions :column="appStore.isMobile ? 1 : 2" border class="detail-table">
            <el-descriptions-item :label="t('profile.userId')">{{ detail?.id ?? t('common.none') }}</el-descriptions-item>
            <el-descriptions-item :label="t('profile.username')">{{ userStore.username || t('common.none') }}</el-descriptions-item>
            <el-descriptions-item :label="t('profile.nickname')">{{ detail?.nickname || t('common.none') }}</el-descriptions-item>
            <el-descriptions-item :label="t('profile.email')">{{ detail?.email || t('common.none') }}</el-descriptions-item>
            <el-descriptions-item :label="t('profile.mobile')">{{ detail?.mobile || t('common.none') }}</el-descriptions-item>
            <el-descriptions-item :label="t('profile.dept')">{{ deptName }}</el-descriptions-item>
            <el-descriptions-item :label="t('profile.status')">
              {{ detail?.enable === 1 ? t('common.enabled') : t('common.disabled') }}
            </el-descriptions-item>
            <el-descriptions-item :label="t('profile.roles')">{{ roleText }}</el-descriptions-item>
            <el-descriptions-item :label="t('profile.permissionCount')">{{ permissionText }}</el-descriptions-item>
            <el-descriptions-item :label="t('profile.avatarFileId')">{{ detail?.avatarFileId ?? t('common.none') }}</el-descriptions-item>
            <el-descriptions-item :label="t('profile.createTime')">{{ formatDateTime(detail?.createTime) }}</el-descriptions-item>
            <el-descriptions-item :label="t('profile.updateTime')">{{ formatDateTime(detail?.updateTime) }}</el-descriptions-item>
          </el-descriptions>
        </div>

        <div class="page-card section-card">
          <h2 class="section-title"><el-icon><Key /></el-icon> {{ t('profile.passwordSection') }}</h2>
          <el-form ref="formRef" :model="form" :rules="rules" label-width="110px" status-icon>
            <el-form-item :label="t('profile.oldPassword')" prop="oldPassword">
              <el-input v-model="form.oldPassword" type="password" show-password :placeholder="t('profile.oldPasswordPlaceholder')" />
            </el-form-item>
            <el-form-item :label="t('profile.newPassword')" prop="newPassword">
              <el-input v-model="form.newPassword" type="password" show-password :placeholder="t('profile.newPasswordPlaceholder')" />
              <div v-if="form.newPassword" class="strength-bar">
                <span
                  v-for="i in 4"
                  :key="i"
                  class="strength-segment"
                  :style="{ background: i <= strength ? strengthColor : '#e5e7eb' }"
                />
                <span class="strength-label" :style="{ color: strengthColor }">{{ t('profile.strength', { text: strengthText }) }}</span>
              </div>
            </el-form-item>
            <el-form-item :label="t('profile.confirmPassword')" prop="confirmPassword">
              <el-input v-model="form.confirmPassword" type="password" show-password :placeholder="t('profile.confirmPasswordPlaceholder')" />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" :loading="loading" @click="handleSubmit">{{ t('profile.submit') }}</el-button>
              <el-button @click="formRef?.resetFields()">{{ t('profile.reset') }}</el-button>
            </el-form-item>
          </el-form>
        </div>
      </div>

      <div class="page-card section-card tip-card">
        <h2 class="section-title"><el-icon><InfoFilled /></el-icon> {{ t('profile.securityTips') }}</h2>
        <ul>
          <li>{{ t('profile.tip1') }}</li>
          <li>{{ t('profile.tip2') }}</li>
          <li>{{ t('profile.tip3') }}</li>
          <li>{{ t('profile.tip4') }}</li>
        </ul>
        <div class="account-meta">
          <div><span>{{ t('profile.currentAccount') }}</span><strong>{{ userStore.username }}</strong></div>
          <div><span>{{ t('profile.roles') }}</span><strong>{{ roleText }}</strong></div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.profile-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.6fr) minmax(260px, 1fr);
  gap: 16px;
  align-items: start;
}

.profile-main {
  display: grid;
  gap: 16px;
  min-width: 0;
}

.section-card {
  padding: 24px;
}

.section-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 18px;
  font-size: 15px;
  font-weight: 600;
  color: #1f2937;
}

.section-title .el-icon {
  color: var(--el-color-primary);
}

.profile-head {
  display: flex;
  align-items: center;
  gap: 20px;
  flex-wrap: wrap;
}

.profile-head-info {
  display: grid;
  gap: 8px;
  min-width: 0;
}

.profile-name {
  font-size: 18px;
  font-weight: 600;
  color: #111827;
}

.profile-sub {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--app-muted);
}

.avatar-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.hidden-input {
  display: none;
}

.avatar-hint {
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid var(--app-border);
  font-size: 12px;
  line-height: 1.7;
  color: var(--app-muted);
}

.detail-table {
  margin-top: 18px;
}

.strength-bar {
  display: flex;
  align-items: center;
  gap: 5px;
  width: 100%;
  margin-top: 6px;
}

.strength-segment {
  flex: 1;
  height: 4px;
  border-radius: 2px;
  transition: background 0.2s;
}

.strength-label {
  font-size: 12px;
  margin-left: 6px;
  white-space: nowrap;
}

.tip-card ul {
  margin: 0;
  padding-left: 18px;
  color: var(--app-muted);
  font-size: 13px;
  line-height: 2;
}

.account-meta {
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid var(--app-border);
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

@media (max-width: 980px) {
  .profile-layout {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 520px) {
  .section-card {
    padding: 16px;
  }

  :deep(.el-form-item__label) {
    width: 96px !important;
  }
}
</style>
