<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, type RouteRecordRaw } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { routes as appRoutes, type AppRouteMeta } from '@/router'
import { useUserStore } from '@/stores/user'

const { t } = useI18n()

interface MenuItem {
  title: string
  icon?: string
  path: string
  children?: MenuItem[]
}

const props = withDefaults(defineProps<{
  collapse?: boolean
}>(), {
  collapse: false,
})

const emit = defineEmits<{
  select: []
}>()

const route = useRoute()
const userStore = useUserStore()

function resolvePath(parent: string, child: string): string {
  return child.startsWith('/') ? child : `${parent.replace(/\/$/, '')}/${child}`
}

function buildMenu(list: RouteRecordRaw[], parentPath = ''): MenuItem[] {
  const result: MenuItem[] = []
  for (const item of list) {
    const meta = item.meta as AppRouteMeta | undefined
    if (meta?.hidden) continue
    if (meta?.permission && !userStore.hasPermission(meta.permission)) continue

    const fullPath = resolvePath(parentPath, item.path)
    const children = item.children ? buildMenu(item.children, fullPath) : []

    if (children.length === 1 && !meta?.alwaysShow && meta?.title) {
      const only = children[0]
      if (only) {
        result.push({ ...only, path: only.path, icon: only.icon || meta?.icon })
      }
      continue
    }

    // 无标题的布局容器路由（如根路由 "/"）直接展开其子菜单
    if (children.length > 0 && !meta?.title) {
      result.push(...children)
      continue
    }

    if (children.length > 0) {
      result.push({
        title: meta?.title ?? '',
        icon: meta?.icon,
        path: fullPath,
        children,
      })
      continue
    }

    if (meta?.title) {
      result.push({ title: meta.title, icon: meta.icon, path: fullPath })
    }
  }
  return result
}

const menuList = computed(() => buildMenu(appRoutes))
const activeMenu = computed(() => route.path)
</script>

<template>
  <el-menu
    :default-active="activeMenu"
    :collapse="props.collapse"
    :unique-opened="true"
    router
    class="sidebar-menu"
    @select="emit('select')"
  >
    <template v-for="item in menuList" :key="item.path">
      <el-sub-menu v-if="item.children && item.children.length" :index="item.path">
        <template #title>
          <el-icon v-if="item.icon"><component :is="item.icon" /></el-icon>
          <span>{{ t(item.title) }}</span>
        </template>
        <el-menu-item v-for="child in item.children" :key="child.path" :index="child.path">
          <el-icon v-if="child.icon"><component :is="child.icon" /></el-icon>
          <span>{{ t(child.title) }}</span>
        </el-menu-item>
      </el-sub-menu>
      <el-menu-item v-else :index="item.path">
        <el-icon v-if="item.icon"><component :is="item.icon" /></el-icon>
        <span>{{ t(item.title) }}</span>
      </el-menu-item>
    </template>
  </el-menu>
</template>

<style scoped>
.sidebar-menu {
  border-right: none;
  background: transparent;
}

.sidebar-menu:not(.el-menu--collapse) {
  width: var(--sidebar-width);
}

:deep(.el-menu--inline) {
  background-color: transparent !important;
}

:deep(.el-menu-item),
:deep(.el-sub-menu__title) {
  height: 48px;
  line-height: 48px;
  color: var(--sidebar-text);
  background-color: transparent;
  border-radius: 8px;
  margin: 3px 8px;
  transition: background-color 0.2s, color 0.2s;
}

:deep(.el-menu-item:hover),
:deep(.el-sub-menu__title:hover) {
  background-color: rgba(255, 255, 255, 0.07) !important;
  color: #fff;
}

:deep(.el-menu-item.is-active) {
  background: linear-gradient(90deg, #3b6ef6 0%, #5b86f8 100%) !important;
  color: #fff !important;
  font-weight: 500;
  box-shadow: 0 4px 12px rgba(59, 110, 246, 0.35);
}

:deep(.el-sub-menu .el-menu-item) {
  padding-left: 42px !important;
  min-width: auto;
}

:deep(.el-sub-menu.is-active > .el-sub-menu__title) {
  color: #fff;
}

:deep(.el-menu--collapse .el-menu-item),
:deep(.el-menu--collapse .el-sub-menu__title) {
  margin: 3px 0;
  border-radius: 0;
}
</style>
