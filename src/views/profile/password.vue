<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { useUserStore } from '@/stores/user'

const userStore = useUserStore()
const formRef = ref<FormInstance>()
const loading = ref(false)

const form = reactive({
  oldPassword: '',
  newPassword: '',
  confirmPassword: '',
})

const rules: FormRules = {
  oldPassword: [{ required: true, message: '请输入原密码', trigger: 'blur' }],
  newPassword: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    { min: 6, message: '新密码长度不能少于 6 位', trigger: 'blur' },
    {
      validator: (_rule, value: string, callback) => {
        if (!value) return callback()
        if (!/[a-zA-Z]/.test(value) || !/\d/.test(value)) {
          callback(new Error('新密码需同时包含字母和数字'))
        } else {
          callback()
        }
      },
      trigger: 'blur',
    },
  ],
  confirmPassword: [
    { required: true, message: '请再次输入新密码', trigger: 'blur' },
    {
      validator: (_rule, value: string, callback) => {
        if (value !== form.newPassword) callback(new Error('两次输入的密码不一致'))
        else callback()
      },
      trigger: 'blur',
    },
  ],
}

const strength = computed(() => {
  const pwd = form.newPassword
  if (!pwd) return 0
  let score = 1
  if (pwd.length >= 8) score++
  if (/[a-zA-Z]/.test(pwd) && /\d/.test(pwd)) score++
  if (/[^a-zA-Z0-9]/.test(pwd)) score++
  return Math.min(4, score)
})

const strengthText = ['', '弱', '中', '强', '极强'][strength.value] ?? ''
const strengthColor = ['', '#ef4444', '#f59e0b', '#3b82f6', '#16a34a'][strength.value] ?? ''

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
    ElMessage.success('密码修改成功，请使用新密码登录')
    formRef.value.resetFields()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '修改失败，请稍后重试')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">修改密码</h1>
        <p class="page-desc">定期更新密码有助于保护账号安全，建议使用字母、数字与符号组合</p>
      </div>
    </div>

    <div class="password-layout">
      <div class="page-card form-card">
        <el-form ref="formRef" :model="form" :rules="rules" label-width="110px" status-icon>
          <el-form-item label="原密码" prop="oldPassword">
            <el-input v-model="form.oldPassword" type="password" show-password placeholder="请输入当前密码" />
          </el-form-item>
          <el-form-item label="新密码" prop="newPassword">
            <el-input v-model="form.newPassword" type="password" show-password placeholder="至少 6 位，包含字母和数字" />
            <div v-if="form.newPassword" class="strength-bar">
              <span
                v-for="i in 4"
                :key="i"
                class="strength-segment"
                :style="{ background: i <= strength ? strengthColor : '#e5e7eb' }"
              />
              <span class="strength-label" :style="{ color: strengthColor }">强度：{{ strengthText }}</span>
            </div>
          </el-form-item>
          <el-form-item label="确认新密码" prop="confirmPassword">
            <el-input v-model="form.confirmPassword" type="password" show-password placeholder="请再次输入新密码" />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" :loading="loading" @click="handleSubmit">确认修改</el-button>
            <el-button @click="formRef?.resetFields()">重置</el-button>
          </el-form-item>
        </el-form>
      </div>

      <div class="page-card tip-card">
        <h3><el-icon><InfoFilled /></el-icon> 安全建议</h3>
        <ul>
          <li>密码长度建议不少于 8 位，混合大小写字母、数字与特殊字符</li>
          <li>请勿与其他网站使用相同密码，避免撞库风险</li>
          <li>修改密码后，当前会话可继续使用，下次登录需使用新密码</li>
          <li>如发现异常登录记录，可在「系统日志」中核查操作轨迹</li>
        </ul>
        <div class="account-meta">
          <div><span>当前账号</span><strong>{{ userStore.username }}</strong></div>
          <div><span>所属角色</span><strong>{{ userStore.roles.join('、') || '—' }}</strong></div>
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
