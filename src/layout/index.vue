<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ElMessageBox } from 'element-plus'
import SidebarMenu from './components/SidebarMenu.vue'
import { useAppStore } from '@/stores/app'
import { useUserStore } from '@/stores/user'
import type { AppRouteMeta } from '@/router'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const appStore = useAppStore()
const userStore = useUserStore()

const breadcrumbs = computed(() => route.matched.filter((item) => (item.meta as AppRouteMeta).title))

async function handleCommand(command: string) {
  if (command === 'password') {
    await router.push('/profile/password')
  } else if (command === 'logout') {
    try {
      await ElMessageBox.confirm(t('layout.logoutConfirm'), t('layout.logoutTitle'), {
        confirmButtonText: t('layout.logoutButton'),
        cancelButtonText: t('common.cancel'),
        type: 'warning',
      })
    } catch {
      return
    }
    await userStore.logout()
    await router.replace('/login')
  }
}
</script>

<template>
  <div class="app-wrapper">
    <!-- 桌面端侧边栏 -->
    <aside v-if="!appStore.isMobile" class="sidebar" :class="{ 'is-collapsed': appStore.sidebarCollapsed }">
      <div class="sidebar-logo" @click="router.push('/dashboard')">
        <div class="logo-mark"><el-icon><DataBoard /></el-icon></div>
        <div v-show="!appStore.sidebarCollapsed" class="logo-text">
          <strong>Admin Pro</strong>
          <span>{{ t('common.appSubtitle') }}</span>
        </div>
      </div>
      <el-scrollbar class="sidebar-scroll">
        <SidebarMenu :collapse="appStore.sidebarCollapsed" />
      </el-scrollbar>
      <div v-show="!appStore.sidebarCollapsed" class="sidebar-footer">
        <el-icon><Lock /></el-icon>
        <span>{{ t('layout.sidebarFooter') }}</span>
      </div>
    </aside>

    <!-- 移动端抽屉导航 -->
    <el-drawer
      v-if="appStore.isMobile"
      v-model="appStore.mobileMenuOpen"
      direction="ltr"
      :size="232"
      :with-header="false"
      class="mobile-drawer"
    >
      <div class="sidebar mobile-sidebar">
        <div class="sidebar-logo" @click="router.push('/dashboard'); appStore.closeMobileMenu()">
          <div class="logo-mark"><el-icon><DataBoard /></el-icon></div>
          <div class="logo-text">
            <strong>Admin Pro</strong>
            <span>{{ t('common.appSubtitle') }}</span>
          </div>
        </div>
        <el-scrollbar class="sidebar-scroll">
          <SidebarMenu :collapse="false" @select="appStore.closeMobileMenu()" />
        </el-scrollbar>
      </div>
    </el-drawer>

    <div class="main-container">
      <header class="app-header">
        <div class="header-left">
          <el-button text class="hamburger" @click="appStore.toggleSidebar()">
            <el-icon :size="20"><component :is="appStore.sidebarCollapsed || appStore.isMobile ? 'Expand' : 'Fold'" /></el-icon>
          </el-button>
          <el-breadcrumb separator="/" class="breadcrumb">
            <el-breadcrumb-item v-for="item in breadcrumbs" :key="item.path">
              {{ t((item.meta as AppRouteMeta).title ?? '') }}
            </el-breadcrumb-item>
          </el-breadcrumb>
        </div>

        <div class="header-right">
          <el-tag v-if="!appStore.isMobile && userStore.roles.length" size="small" effect="plain" round>
            {{ userStore.roles[0] }}
          </el-tag>
          <el-dropdown trigger="click" @command="handleCommand">
            <div class="user-trigger">
              <div class="avatar">{{ userStore.nickname.slice(0, 1).toUpperCase() }}</div>
              <span v-if="!appStore.isMobile" class="user-name">{{ userStore.nickname }}</span>
              <el-icon v-if="!appStore.isMobile"><ArrowDown /></el-icon>
            </div>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="password">
                  <el-icon><Key /></el-icon>{{ t('layout.changePassword') }}
                </el-dropdown-item>
                <el-dropdown-item command="logout" divided>
                  <el-icon><SwitchButton /></el-icon>{{ t('layout.logout') }}
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </header>

      <main class="app-main">
        <router-view v-slot="{ Component }">
          <transition name="fade-slide" mode="out-in">
            <component :is="Component" :key="route.fullPath" />
          </transition>
        </router-view>
      </main>
    </div>
  </div>
</template>

<style scoped>
.app-wrapper {
  display: flex;
  height: 100%;
  overflow: hidden;
}

.sidebar {
  display: flex;
  flex-direction: column;
  width: var(--sidebar-width);
  flex-shrink: 0;
  background: var(--sidebar-bg);
  color: var(--sidebar-text);
  transition: width 0.25s ease;
  z-index: 10;
}

.sidebar.is-collapsed {
  width: var(--sidebar-width-collapsed);
}

.sidebar-logo {
  display: flex;
  align-items: center;
  gap: 12px;
  height: var(--header-height);
  padding: 0 16px;
  cursor: pointer;
  border-bottom: 1px solid rgba(255, 255, 255, 0.07);
  flex-shrink: 0;
}

.logo-mark {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  color: #fff;
  background: linear-gradient(135deg, #3b6ef6, #60a5fa);
  box-shadow: 0 4px 12px rgba(59, 110, 246, 0.4);
  font-size: 18px;
}

.logo-text {
  display: flex;
  flex-direction: column;
  line-height: 1.25;
  white-space: nowrap;
}

.logo-text strong {
  color: #fff;
  font-size: 15px;
  letter-spacing: 0.3px;
}

.logo-text span {
  font-size: 11px;
  color: #7f92b2;
  margin-top: 2px;
}

.sidebar-scroll {
  flex: 1;
  padding: 12px 0;
}

.sidebar-footer {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 14px 18px;
  font-size: 12px;
  color: #6d80a1;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
  white-space: nowrap;
}

.main-container {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.app-header {
  height: var(--header-height);
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 20px;
  background: var(--app-surface);
  border-bottom: 1px solid var(--app-border);
}

.header-left,
.header-right {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.hamburger {
  padding: 6px;
  margin-left: -6px;
  color: #4b5563;
}

.breadcrumb {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.user-trigger {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  outline: none;
  padding: 4px 6px;
  border-radius: 8px;
}

.user-trigger:hover {
  background: #f3f6fc;
}

.avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: linear-gradient(135deg, #3b6ef6, #7aa2fa);
  color: #fff;
  font-size: 13px;
  font-weight: 600;
}

.user-name {
  font-size: 14px;
  color: #374151;
  max-width: 110px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.app-main {
  flex: 1;
  overflow-y: auto;
  padding: 20px;
}

.mobile-sidebar {
  height: 100%;
}

.fade-slide-enter-active,
.fade-slide-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.fade-slide-enter-from {
  opacity: 0;
  transform: translateY(6px);
}

.fade-slide-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

@media (max-width: 767px) {
  .app-header {
    padding: 0 12px;
  }

  .app-main {
    padding: 14px;
  }

  .mobile-drawer :deep(.el-drawer__body) {
    padding: 0;
  }
}
</style>
