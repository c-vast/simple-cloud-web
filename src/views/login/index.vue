<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { useUserStore } from '@/stores/user'

const router = useRouter()
const route = useRoute()
const userStore = useUserStore()

const formRef = ref<FormInstance>()
const loading = ref(false)
const errorMessage = ref('')

const form = reactive({
  username: '',
  password: '',
})

const rules: FormRules = {
  username: [{ required: true, message: '请输入用户名', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }],
}

async function handleSubmit() {
  if (!formRef.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return

  loading.value = true
  errorMessage.value = ''
  try {
    await userStore.login({ username: form.username.trim(), password: form.password })
    ElMessage.success('登录成功，欢迎回来')
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : ''
    await router.replace(redirect.startsWith('/') && !redirect.startsWith('/login') ? redirect : '/dashboard')
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '登录失败，请稍后重试'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="login-page">
    <div class="login-brand">
      <div class="brand-inner">
        <div class="brand-logo">
          <div class="logo-mark"><el-icon><DataBoard /></el-icon></div>
          <span>Admin Pro</span>
        </div>
        <h1>简洁、安全、可扩展的<br />企业级后台管理方案</h1>
        <p class="brand-subtitle">对接 Simple Cloud 微服务后端，提供完整的用户认证、按钮级权限控制与操作审计能力。</p>
        <div class="feature-list">
          <div class="feature-item">
            <el-icon><Key /></el-icon>
            <span>细粒度按钮级权限控制</span>
          </div>
          <div class="feature-item">
            <el-icon><Monitor /></el-icon>
            <span>桌面端与移动端自适应</span>
          </div>
          <div class="feature-item">
            <el-icon><Document /></el-icon>
            <span>完整系统日志与操作追踪</span>
          </div>
        </div>
      </div>
      <div class="brand-deco deco-one" />
      <div class="brand-deco deco-two" />
    </div>

    <div class="login-form-side">
      <div class="login-card">
        <div class="login-mobile-brand">
          <div class="logo-mark"><el-icon><DataBoard /></el-icon></div>
          <strong>Admin Pro</strong>
        </div>
        <h2>欢迎登录</h2>
        <p class="login-subtitle">请输入 Simple Cloud 系统账号和密码</p>

        <el-alert
          v-if="errorMessage"
          :title="errorMessage"
          type="error"
          show-icon
          :closable="false"
          class="login-error"
        />

        <el-form ref="formRef" :model="form" :rules="rules" label-position="top" @keyup.enter="handleSubmit">
          <el-form-item label="用户名" prop="username">
            <el-input v-model="form.username" size="large" placeholder="请输入用户名" clearable>
              <template #prefix><el-icon><User /></el-icon></template>
            </el-input>
          </el-form-item>
          <el-form-item label="密码" prop="password">
            <el-input v-model="form.password" size="large" type="password" show-password placeholder="请输入密码">
              <template #prefix><el-icon><Lock /></el-icon></template>
            </el-input>
          </el-form-item>
          <el-button type="primary" size="large" class="submit-btn" :loading="loading" @click="handleSubmit">
            {{ loading ? '登录中...' : '登 录' }}
          </el-button>
        </el-form>

        <div class="login-tip">
          <el-icon><InfoFilled /></el-icon>
          <span>账号由后端 simple-user 服务提供，默认内置超级管理员账号为 admin</span>
        </div>
      </div>
      <p class="copyright">© 2026 Admin Pro · Simple Cloud 后台管理系统</p>
    </div>
  </div>
</template>

<style scoped>
.login-page {
  display: flex;
  min-height: 100%;
  background: var(--app-surface);
}

.login-brand {
  position: relative;
  flex: 1;
  display: flex;
  align-items: center;
  padding: 60px 8%;
  overflow: hidden;
  color: #fff;
  background: linear-gradient(145deg, #14213d 0%, #1e3a8a 55%, #3b6ef6 100%);
}

.brand-inner {
  position: relative;
  z-index: 2;
  max-width: 480px;
}

.brand-logo {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 20px;
  font-weight: 600;
  margin-bottom: 48px;
}

.logo-mark {
  width: 38px;
  height: 38px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  background: linear-gradient(135deg, #60a5fa, #3b6ef6);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.22);
  font-size: 20px;
}

.login-brand h1 {
  margin: 0;
  font-size: 34px;
  line-height: 1.4;
  font-weight: 650;
  letter-spacing: 0.5px;
}

.brand-subtitle {
  margin: 20px 0 36px;
  font-size: 15px;
  line-height: 1.8;
  color: #c5d4f0;
}

.feature-list {
  display: grid;
  gap: 14px;
}

.feature-item {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 14px;
  color: #e2eaff;
}

.feature-item .el-icon {
  padding: 6px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.12);
  font-size: 15px;
}

.brand-deco {
  position: absolute;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(255, 255, 255, 0.04);
}

.deco-one {
  width: 460px;
  height: 460px;
  right: -160px;
  top: -140px;
}

.deco-two {
  width: 280px;
  height: 280px;
  left: -100px;
  bottom: -110px;
}

.login-form-side {
  width: 480px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 32px;
  background: #f8fafd;
}

.login-card {
  width: 100%;
  max-width: 380px;
  padding: 34px 32px 28px;
  background: #fff;
  border: 1px solid var(--app-border);
  border-radius: 14px;
  box-shadow: 0 10px 32px rgba(15, 23, 42, 0.06);
}

.login-mobile-brand {
  display: none;
  align-items: center;
  gap: 10px;
  margin-bottom: 20px;
  font-size: 18px;
}

.login-mobile-brand .logo-mark {
  width: 32px;
  height: 32px;
  font-size: 17px;
}

.login-card h2 {
  margin: 0;
  font-size: 24px;
  font-weight: 600;
  color: #111827;
}

.login-subtitle {
  margin: 8px 0 26px;
  font-size: 13px;
  color: var(--app-muted);
}

.login-error {
  margin-bottom: 16px;
}

.submit-btn {
  width: 100%;
  margin-top: 6px;
  letter-spacing: 2px;
}

.login-tip {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin-top: 22px;
  padding-top: 16px;
  border-top: 1px dashed var(--app-border);
  font-size: 12px;
  line-height: 1.6;
  color: #9ca3af;
}

.login-tip .el-icon {
  margin-top: 2px;
  flex-shrink: 0;
}

.copyright {
  margin: 24px 0 0;
  font-size: 12px;
  color: #9ca3af;
}

@media (max-width: 960px) {
  .login-brand {
    display: none;
  }

  .login-form-side {
    width: 100%;
    min-height: 100%;
    background: linear-gradient(160deg, #eef3ff 0%, #f8fafd 45%);
    padding: 24px 16px;
  }

  .login-mobile-brand {
    display: flex;
  }
}

@media (max-width: 480px) {
  .login-card {
    padding: 24px 20px;
  }
}
</style>
