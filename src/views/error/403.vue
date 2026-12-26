<script setup lang="ts">
import { useRouter } from 'vue-router'

const router = useRouter()
</script>

<template>
  <div class="error-page">
    <div class="page-card error-card">
      <div class="error-icon danger"><el-icon><Lock /></el-icon></div>
      <h1>403</h1>
      <h2>没有权限访问该页面</h2>
      <p>当前账号的角色未被授予此菜单权限，请联系系统管理员进行授权。</p>
      <div class="error-actions">
        <el-button type="primary" @click="router.replace('/dashboard')">返回工作台</el-button>
        <el-button @click="router.back()">返回上一页</el-button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.error-page {
  display: grid;
  place-items: center;
  min-height: calc(100vh - 100px);
  padding: 20px;
}

.error-card {
  width: 100%;
  max-width: 440px;
  padding: 48px 32px;
  text-align: center;
}

.error-icon {
  width: 72px;
  height: 72px;
  margin: 0 auto 18px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 32px;
}

.error-icon.danger {
  background: #fef2f2;
  color: #ef4444;
}

.error-card h1 {
  margin: 0;
  font-size: 48px;
  font-weight: 700;
  color: #111827;
}

.error-card h2 {
  margin: 8px 0 12px;
  font-size: 18px;
}

.error-card p {
  margin: 0 0 24px;
  font-size: 13px;
  line-height: 1.8;
  color: var(--app-muted);
}

.error-actions {
  display: flex;
  justify-content: center;
  gap: 10px;
  flex-wrap: wrap;
}
</style>
