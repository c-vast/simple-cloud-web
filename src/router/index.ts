import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { ElMessage } from 'element-plus'
import Layout from '@/layout/index.vue'
import { useUserStore } from '@/stores/user'

export interface AppRouteMeta {
  title?: string
  icon?: string
  permission?: string
  public?: boolean
  hidden?: boolean
  alwaysShow?: boolean
  affix?: boolean
}

export const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/views/login/index.vue'),
    meta: { title: '登录', public: true, hidden: true } satisfies AppRouteMeta,
  },
  {
    path: '/',
    component: Layout,
    redirect: '/dashboard',
    children: [
      {
        path: 'dashboard',
        name: 'Dashboard',
        component: () => import('@/views/dashboard/index.vue'),
        meta: { title: '工作台', icon: 'Odometer', affix: true } satisfies AppRouteMeta,
      },
      {
        path: 'system',
        name: 'System',
        redirect: '/system/user',
        meta: { title: '系统管理', icon: 'Setting', alwaysShow: true } satisfies AppRouteMeta,
        children: [
          {
            path: 'user',
            name: 'UserManage',
            component: () => import('@/views/system/user/index.vue'),
            meta: { title: '用户管理', permission: 'system:user:list' } satisfies AppRouteMeta,
          },
          {
            path: 'role',
            name: 'RoleManage',
            component: () => import('@/views/system/role/index.vue'),
            meta: { title: '角色管理', permission: 'system:role:list' } satisfies AppRouteMeta,
          },
          {
            path: 'dept',
            name: 'DeptManage',
            component: () => import('@/views/system/dept/index.vue'),
            meta: { title: '部门管理', permission: 'system:dept:list' } satisfies AppRouteMeta,
          },
          {
            path: 'permission',
            name: 'PermissionManage',
            component: () => import('@/views/system/permission/index.vue'),
            meta: { title: '权限管理', permission: 'system:permission:list' } satisfies AppRouteMeta,
          },
          {
            path: 'dict',
            name: 'DictManage',
            component: () => import('@/views/system/dict/index.vue'),
            meta: { title: '字典管理', permission: 'system:dict:list' } satisfies AppRouteMeta,
          },
          {
            path: 'log',
            name: 'LogManage',
            component: () => import('@/views/system/log/index.vue'),
            meta: { title: '操作日志', permission: 'system:operationLog:list' } satisfies AppRouteMeta,
          },
        ],
      },
      {
        path: 'profile',
        name: 'Profile',
        redirect: '/profile/password',
        meta: { title: '个人中心', icon: 'User', alwaysShow: true } satisfies AppRouteMeta,
        children: [
          {
            path: 'password',
            name: 'ChangePassword',
            component: () => import('@/views/profile/password.vue'),
            meta: { title: '修改密码' } satisfies AppRouteMeta,
          },
        ],
      },
    ],
  },
  {
    path: '/403',
    name: 'Forbidden',
    component: () => import('@/views/error/403.vue'),
    meta: { title: '无权访问', hidden: true } satisfies AppRouteMeta,
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    component: () => import('@/views/error/404.vue'),
    meta: { title: '页面不存在', hidden: true } satisfies AppRouteMeta,
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
})

router.beforeEach(async (to) => {
  const meta = to.meta as AppRouteMeta
  const userStore = useUserStore()

  if (meta.public) return true

  if (!userStore.token) {
    return { path: '/login', query: { redirect: to.fullPath } }
  }

  if (!userStore.userInfo) {
    try {
      await userStore.getInfo()
    } catch {
      userStore.resetState()
      return { path: '/login', query: { redirect: to.fullPath } }
    }
  }

  if (meta.permission && !userStore.hasPermission(meta.permission)) {
    ElMessage.error('没有权限访问该页面')
    return { path: '/403' }
  }

  return true
})

router.afterEach((to) => {
  const title = (to.meta as AppRouteMeta).title
  document.title = title ? `${title} · Admin Pro` : 'Admin Pro · 后台管理系统'
})

window.addEventListener('auth:unauthorized', () => {
  if (router.currentRoute.value.path !== '/login') {
    void router.replace({ path: '/login', query: { redirect: router.currentRoute.value.fullPath } })
  }
})

export default router
