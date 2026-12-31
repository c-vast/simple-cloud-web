import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { ElMessage } from 'element-plus'
import Layout from '@/layout/index.vue'
import { i18n } from '@/locales'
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
    meta: { title: 'route.login', public: true, hidden: true } satisfies AppRouteMeta,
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
        meta: { title: 'route.dashboard', icon: 'Odometer', affix: true } satisfies AppRouteMeta,
      },
      {
        path: 'system',
        name: 'System',
        redirect: '/system/user',
        meta: { title: 'route.system', icon: 'Setting', alwaysShow: true } satisfies AppRouteMeta,
        children: [
          {
            path: 'user',
            name: 'UserManage',
            component: () => import('@/views/system/user/index.vue'),
            meta: { title: 'route.user', permission: 'system:user:list' } satisfies AppRouteMeta,
          },
          {
            path: 'role',
            name: 'RoleManage',
            component: () => import('@/views/system/role/index.vue'),
            meta: { title: 'route.role', permission: 'system:role:list' } satisfies AppRouteMeta,
          },
          {
            path: 'dept',
            name: 'DeptManage',
            component: () => import('@/views/system/dept/index.vue'),
            meta: { title: 'route.dept', permission: 'system:dept:list' } satisfies AppRouteMeta,
          },
          {
            path: 'permission',
            name: 'PermissionManage',
            component: () => import('@/views/system/permission/index.vue'),
            meta: { title: 'route.permission', permission: 'system:permission:list' } satisfies AppRouteMeta,
          },
          {
            path: 'dict',
            name: 'DictManage',
            component: () => import('@/views/system/dict/index.vue'),
            meta: { title: 'route.dict', permission: 'system:dict:list' } satisfies AppRouteMeta,
          },
          {
            path: 'log',
            name: 'LogManage',
            component: () => import('@/views/system/log/index.vue'),
            meta: { title: 'route.log', permission: 'system:operationLog:list' } satisfies AppRouteMeta,
          },
        ],
      },
      {
        path: 'notice',
        name: 'Notice',
        redirect: '/notice/my',
        meta: { title: 'route.notice', icon: 'Bell', alwaysShow: true } satisfies AppRouteMeta,
        children: [
          {
            path: 'my',
            name: 'NoticeMy',
            component: () => import('@/views/notice/my/index.vue'),
            meta: { title: 'route.noticeMy' } satisfies AppRouteMeta,
          },
          {
            path: 'announcement',
            name: 'NoticeAnnouncement',
            component: () => import('@/views/notice/announcement/index.vue'),
            meta: { title: 'route.noticeAnnouncement', permission: 'notice:announcement:list' } satisfies AppRouteMeta,
          },
          {
            path: 'subscription',
            name: 'NoticeSubscription',
            component: () => import('@/views/notice/subscription/index.vue'),
            meta: { title: 'route.noticeSubscription' } satisfies AppRouteMeta,
          },
        ],
      },
      {
        path: 'file',
        name: 'File',
        redirect: '/file/management',
        meta: { title: 'route.file', icon: 'Folder', alwaysShow: true } satisfies AppRouteMeta,
        children: [
          {
            path: 'management',
            name: 'FileManagement',
            component: () => import('@/views/file/management/index.vue'),
            meta: { title: 'route.fileManagement', permission: 'file:file:list' } satisfies AppRouteMeta,
          },
        ],
      },
      {
        path: 'profile',
        name: 'Profile',
        redirect: '/profile/avatar',
        meta: { title: 'route.profile', icon: 'User', alwaysShow: true } satisfies AppRouteMeta,
        children: [
          {
            path: 'avatar',
            name: 'ProfileAvatar',
            component: () => import('@/views/profile/avatar.vue'),
            meta: { title: 'route.avatar' } satisfies AppRouteMeta,
          },
          {
            path: 'password',
            name: 'ChangePassword',
            component: () => import('@/views/profile/password.vue'),
            meta: { title: 'route.password' } satisfies AppRouteMeta,
          },
        ],
      },
    ],
  },
  {
    path: '/403',
    name: 'Forbidden',
    component: () => import('@/views/error/403.vue'),
    meta: { title: 'route.forbidden', hidden: true } satisfies AppRouteMeta,
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    component: () => import('@/views/error/404.vue'),
    meta: { title: 'route.notFound', hidden: true } satisfies AppRouteMeta,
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
    ElMessage.error(i18n.global.t('route.noPermission'))
    return { path: '/403' }
  }

  return true
})

window.addEventListener('auth:unauthorized', () => {
  if (router.currentRoute.value.path !== '/login') {
    void router.replace({ path: '/login', query: { redirect: router.currentRoute.value.fullPath } })
  }
})

export default router
