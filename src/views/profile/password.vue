<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { useUserStore } from '@/stores/user'

const { t } = useI18n()
const userStore = useUserStore()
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
        <h1 class="page-title">{{ t('route.password') }}</h1>
        <p class="page-desc">{{ t('profile.desc') }}</p>
      </div>
    </div>

    <div class="password-layout">
      <div class="page-card form-card">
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

      <div class="page-card tip-card">
        <h3><el-icon><InfoFilled /></el-icon> {{ t('profile.securityTips') }}</h3>
        <ul>
          <li>{{ t('profile.tip1') }}</li>
          <li>{{ t('profile.tip2') }}</li>
          <li>{{ t('profile.tip3') }}</li>
          <li>{{ t('profile.tip4') }}</li>
        </ul>
        <div class="account-meta">
          <div><span>{{ t('profile.currentAccount') }}</span><strong>{{ userStore.username }}</strong></div>
          <div><span>{{ t('profile.roles') }}</span><strong>{{ userStore.roles.join('、') || t('common.none') }}</strong></div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.password-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) minmax(260px, 1fr);
  gap: 16px;
  align-items: start;
}

.form-card,
.tip-card {
  padding: 24px;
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

.tip-card h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 14px;
  font-size: 15px;
  color: #1f2937;
}

.tip-card h3 .el-icon {
  color: var(--el-color-primary);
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
  font-size: 13px;
}

.account-meta span {
  color: var(--app-muted);
}

@media (max-width: 860px) {
  .password-layout {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 520px) {
  .form-card,
  .tip-card {
    padding: 16px;
  }

  :deep(.el-form-item__label) {
    width: 96px !important;
  }
}
</style>
