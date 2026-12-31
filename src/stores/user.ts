import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { authApi, userApi, type ChangePasswordVO, type LoginParams, type LongId, type SysMenuDTO, type UserDetailDTO } from '@/api'
import { clearTokens, getAccessToken, getRefreshToken, setTokens } from '@/api/request'
import { i18n } from '@/locales'
import { parseJwtClaims } from '@/utils/jwt'

const SUPER_ADMIN_PERMISSION = '*:*:*'

export const useUserStore = defineStore('user', () => {
  const token = ref(getAccessToken())
  const refreshToken = ref(getRefreshToken())
  const userId = ref<LongId | null>(null)
  const username = ref('')
  const userInfo = ref<UserDetailDTO | null>(null)
  const permissions = ref<string[]>([])
  const roleCodes = ref<string[]>([])
  const menus = ref<SysMenuDTO[]>([])

  const nickname = computed(() => userInfo.value?.nickname || username.value || i18n.global.t('common.notLoggedIn'))
  const avatarFileId = computed(() => userInfo.value?.avatarFileId ?? null)
  const avatarUrl = computed(() => userInfo.value?.avatarUrl ?? null)
  const roles = computed(() => roleCodes.value)
  const isSuperAdmin = computed(() => permissions.value.includes(SUPER_ADMIN_PERMISSION))

  /** 与后端 PermissionAspect 一致：*:*:* 为超管通配权限 */
  function hasPermission(code?: string | string[]): boolean {
    if (!code) return true
    if (permissions.value.includes(SUPER_ADMIN_PERMISSION)) return true
    const codes = Array.isArray(code) ? code : [code]
    return codes.some((item) => permissions.value.includes(item))
  }

  function syncClaimsFromToken() {
    const claims = parseJwtClaims(token.value)
    if (claims?.userId !== undefined && claims.userId !== null) userId.value = claims.userId
    if (claims?.sub) username.value = claims.sub
  }

  async function login(params: LoginParams) {
    const res = await authApi.login(params)
    token.value = res.accessToken
    refreshToken.value = res.refreshToken ?? ''
    setTokens(res.accessToken, res.refreshToken)
    syncClaimsFromToken()
    await getInfo()
    return { accessToken: res.accessToken, refreshToken: res.refreshToken }
  }

  async function getInfo(): Promise<UserDetailDTO | null> {
    token.value = getAccessToken()
    refreshToken.value = getRefreshToken()
    if (!token.value) {
      resetState()
      return null
    }
    if (!userId.value) syncClaimsFromToken()
    if (!userId.value) {
      resetState()
      return null
    }
    const [detail, perm] = await Promise.all([
      authApi.getUserDetail(userId.value),
      authApi.getUserPermissions(userId.value),
    ])
    userInfo.value = detail
    username.value = detail?.username || username.value
    permissions.value = perm?.permissions ?? []
    roleCodes.value = perm?.roleCodes ?? []
    menus.value = perm?.menus ?? []
    return detail
  }

  async function changePassword(params: ChangePasswordVO) {
    await authApi.changePassword(params)
  }

  /** 上传头像后同步用户详情（含新的 avatarFileId / avatarUrl，用于刷新顶部栏头像缓存） */
  async function uploadAvatar(file: File) {
    const detail = await userApi.uploadAvatar(file)
    if (detail) {
      userInfo.value = detail
      username.value = detail.username || username.value
    }
    return detail
  }

  /** 删除头像后清除本地头像字段，与后端缓存刷新保持一致 */
  async function deleteAvatar() {
    await userApi.deleteAvatar()
    if (userInfo.value) {
      userInfo.value = { ...userInfo.value, avatarFileId: null, avatarUrl: null }
    }
  }

  /** 网关无登出接口，直接清理本地令牌与权限缓存 */
  function logout() {
    resetState()
  }

  function resetState() {
    token.value = ''
    refreshToken.value = ''
    userId.value = null
    username.value = ''
    userInfo.value = null
    permissions.value = []
    roleCodes.value = []
    menus.value = []
    clearTokens()
  }

  // 已登录但刷新页面时先还原 JWT 中的用户标识
  if (token.value) syncClaimsFromToken()

  return {
    token,
    refreshToken,
    userId,
    username,
    userInfo,
    permissions,
    roleCodes,
    menus,
    nickname,
    avatarFileId,
    avatarUrl,
    roles,
    isSuperAdmin,
    hasPermission,
    login,
    getInfo,
    changePassword,
    uploadAvatar,
    deleteAvatar,
    logout,
    resetState,
  }
})
