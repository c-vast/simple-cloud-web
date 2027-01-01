import type { AxiosProgressEvent, AxiosResponse } from 'axios'
import { i18n } from '@/locales'
import { downloadFile, request, toFormParams } from './request'
import type {
  ChangePasswordVO,
  DictGroupResult,
  FileInfoDTO,
  FileQueryVO,
  LoginParams,
  LoginResultDTO,
  LongId,
  NoticeAnnouncementDTO,
  NoticeMyItemDTO,
  NoticeMyQueryVO,
  NoticeQueryVO,
  NoticeSaveVO,
  NoticeStatsDTO,
  NoticeSubscriptionDTO,
  NoticeSubscriptionVO,
  OperationLogItem,
  OperationLogQueryVO,
  OperationLogSearchResultVO,
  OperationLogSearchVO,
  PageResult,
  ResetPasswordVO,
  RoleAssignVO,
  SysDeptDTO,
  SysDeptVO,
  SysDictDTO,
  SysDictVO,
  SysMenuDTO,
  SysMenuVO,
  SysRoleDTO,
  SysRoleVO,
  UploadInitDTO,
  UploadInitVO,
  UploadPartDTO,
  UploadStatusDTO,
  UserDetailDTO,
  UserPermissionDTO,
  UserQueryVO,
  UserAddVO,
  UserUpdateVO,
} from './types'

const FORM_HEADER = { 'Content-Type': 'application/x-www-form-urlencoded' }

/** 认证与当前用户信息（网关 /api/auths、/api/users、/api/systems） */
export const authApi = {
  login: (params: LoginParams) =>
    request<LoginResultDTO>({
      url: '/auths/auth/login',
      method: 'POST',
      headers: FORM_HEADER,
      data: toFormParams(params),
      silent: true,
    }),
  refreshToken: (accessToken: string, refreshToken: string) =>
    request<LoginResultDTO>({
      url: '/auths/auth/refreshToken',
      method: 'POST',
      headers: FORM_HEADER,
      data: toFormParams({ accessToken, refreshToken }),
      silent: true,
    }),
  getUserDetail: (id: LongId) =>
    request<UserDetailDTO>({ url: '/users/user/detail', params: { id } }),
  getUserPermissions: (userId: LongId) =>
    request<UserPermissionDTO>({ url: '/systems/sysPermission/getUserPermissions', params: { userId } }),
  changePassword: (params: ChangePasswordVO) =>
    request<null>({ url: '/users/user/changePassword', method: 'POST', data: params, silent: true }),
}

export const userApi = {
  list: (params: UserQueryVO) =>
    request<PageResult<UserDetailDTO>>({ url: '/users/user/listUsers', params }),
  create: (data: UserAddVO) =>
    request<null>({ url: '/users/user/add', method: 'POST', data }),
  update: (data: UserUpdateVO) =>
    request<null>({ url: '/users/user/update', method: 'POST', data }),
  updateEnable: (id: LongId, enable: number) =>
    request<null>({
      url: '/users/user/updateEnable',
      method: 'POST',
      headers: FORM_HEADER,
      data: toFormParams({ id, enable }),
    }),
  remove: (id: LongId) =>
    request<null>({ url: '/users/user/remove', method: 'DELETE', params: { id } }),
  resetPassword: (data: ResetPasswordVO) =>
    request<null>({ url: '/users/user/resetPassword', method: 'POST', data }),
  batchUpdateEnable: (ids: LongId[], enable: number) =>
    request<null>({
      url: '/users/user/batchUpdateEnable',
      method: 'POST',
      headers: FORM_HEADER,
      data: toFormParams({ ids: ids.join(','), enable }),
    }),
  batchRemove: (ids: LongId[]) =>
    request<null>({ url: '/users/user/batchRemove', method: 'DELETE', params: { ids: ids.join(',') } }),
  importUsers: (file: File) => {
    const formData = new FormData()
    formData.append('file', file)
    return request<string>({ url: '/users/user/import', method: 'POST', data: formData })
  },
  /** 导出用户：与 listUsers 使用相同的 UserQueryVO 查询条件（含 deptId） */
  exportUsers: (params?: UserQueryVO, fileName = i18n.global.t('user.exportFileName')) =>
    downloadFile({ url: '/users/user/export', method: 'GET', params, fileName }),
  importTemplate: (fileName = i18n.global.t('user.importTemplateFileName')) =>
    downloadFile({ url: '/users/user/importTemplate', method: 'GET', fileName }),
  /** 上传当前登录用户头像，返回含 avatarFileId / avatarUrl 的用户详情 */
  uploadAvatar: (file: File) => {
    const formData = new FormData()
    formData.append('file', file)
    return request<UserDetailDTO>({ url: '/users/user/avatar', method: 'POST', data: formData, timeout: 0 })
  },
  /** 删除当前登录用户头像并清理文件服务对象 */
  deleteAvatar: () => request<null>({ url: '/users/user/avatar', method: 'DELETE' }),
  /** 读取指定用户头像图片字节（后端接口需登录态，故使用 axios 透传 Authorization） */
  getAvatar: (userId: LongId, avatarFileId?: LongId | null, options?: { signal?: AbortSignal }) =>
    request<AxiosResponse<Blob>>({
      url: `/users/user/avatar/${userId}`,
      method: 'GET',
      params: avatarFileId !== null && avatarFileId !== undefined ? { fileId: avatarFileId } : undefined,
      responseType: 'blob',
      rawResponse: true,
      silent: true,
      timeout: 0,
      signal: options?.signal,
    }),
}

/** 角色管理（后端 SysRoleController 的 @RequirePermission 对应 system:role:* 权限码） */
export const roleApi = {
  listAll: () => request<SysRoleDTO[]>({ url: '/systems/sysRole/listAll' }),
  save: (data: SysRoleVO) => request<null>({ url: '/systems/sysRole/save', method: 'POST', data }),
  update: (data: SysRoleVO) => request<null>({ url: '/systems/sysRole/update', method: 'POST', data }),
  remove: (id: LongId) => request<null>({ url: '/systems/sysRole/remove', method: 'DELETE', params: { id } }),
  assignMenus: (roleId: LongId, menuIds: LongId[]) =>
    request<null>({ url: '/systems/sysRole/assignMenus', method: 'POST', data: { roleId, menuIds } satisfies RoleAssignVO }),
  listMenuIdsByRoleId: (roleId: LongId) =>
    request<LongId[]>({ url: '/systems/sysRole/listMenuIdsByRoleId', params: { roleId } }),
  assignUsers: (roleId: LongId, userIds: LongId[]) =>
    request<null>({ url: '/systems/sysRole/assignUsers', method: 'POST', data: { roleId, userIds } satisfies RoleAssignVO }),
  listUsersByRoleId: (roleId: LongId) =>
    request<UserDetailDTO[]>({ url: '/systems/sysRole/listUsersByRoleId', params: { roleId } }),
  listRolesByUserId: (userId: LongId) =>
    request<SysRoleDTO[]>({ url: '/systems/sysRole/listRolesByUserId', params: { userId } }),
  getById: (id: LongId) =>
    request<SysRoleDTO>({ url: '/systems/sysRole/getById', params: { id } }),
  assignDepts: (roleId: LongId, deptIds: LongId[]) =>
    request<null>({ url: '/systems/sysRole/assignDepts', method: 'POST', data: { roleId, deptIds } satisfies RoleAssignVO }),
  listDeptIdsByRoleId: (roleId: LongId) =>
    request<LongId[]>({ url: '/systems/sysRole/listDeptIdsByRoleId', params: { roleId } }),
}

/** 菜单与按钮权限管理（后端 SysMenuController 的 @RequirePermission 对应 system:menu:* 权限码） */
export const permissionApi = {
  listTree: () => request<SysMenuDTO[]>({ url: '/systems/sysMenu/listTree' }),
  getById: (id: LongId) => request<SysMenuDTO>({ url: '/systems/sysMenu/getById', params: { id } }),
  save: (data: SysMenuVO) => request<null>({ url: '/systems/sysMenu/save', method: 'POST', data }),
  update: (data: SysMenuVO) => request<null>({ url: '/systems/sysMenu/update', method: 'POST', data }),
  remove: (id: LongId) => request<null>({ url: '/systems/sysMenu/remove', method: 'DELETE', params: { id } }),
}

/** 部门管理（后端 SysDeptController 的 @RequirePermission 对应 system:dept:* 权限码） */
export const deptApi = {
  listTree: () => request<SysDeptDTO[]>({ url: '/systems/sysDept/listTree' }),
  getById: (id: LongId) => request<SysDeptDTO>({ url: '/systems/sysDept/getById', params: { id } }),
  save: (data: SysDeptVO) => request<null>({ url: '/systems/sysDept/save', method: 'POST', data }),
  update: (data: SysDeptVO) => request<null>({ url: '/systems/sysDept/update', method: 'POST', data }),
  remove: (id: LongId) => request<null>({ url: '/systems/sysDept/remove', method: 'DELETE', params: { id } }),
  /** 查询指定ID中实际存在的部门ID（校验用户/角色所关联部门的有效性） */
  listExistingIds: (ids: LongId[]) =>
    request<LongId[]>({ url: '/systems/sysDept/listExistingIds', params: { ids: ids.join(',') }, silent: true }),
}

/** 字典管理（对应 SysDictController 与 sql/sys_sql.sql 中 system:dict:* 权限码） */
export const dictApi = {
  translate: (dictType: string, code: string) =>
    request<string>({
      url: '/systems/sysDict/translate',
      method: 'POST',
      headers: FORM_HEADER,
      data: toFormParams({ dictType, code }),
    }),
  getById: (id: LongId) => request<SysDictDTO>({ url: '/systems/sysDict/getById', params: { id } }),
  listAll: () => request<SysDictDTO[]>({ url: '/systems/sysDict/listAll' }),
  listByType: (dictType: string) =>
    request<SysDictDTO[]>({ url: '/systems/sysDict/listByType', params: { dictType } }),
  listGroupByType: () => request<DictGroupResult>({ url: '/systems/sysDict/listGroupByType' }),
  save: (data: SysDictVO) => request<null>({ url: '/systems/sysDict/save', method: 'POST', data }),
  update: (data: SysDictVO) => request<null>({ url: '/systems/sysDict/update', method: 'POST', data }),
  remove: (id: LongId) => request<null>({ url: '/systems/sysDict/remove', method: 'DELETE', params: { id } }),
  batchSave: (list: SysDictVO[]) =>
    request<null>({ url: '/systems/sysDict/batchSave', method: 'POST', data: list }),
  refreshCache: (dictType: string) =>
    request<null>({
      url: '/systems/sysDict/refreshCache',
      method: 'POST',
      headers: FORM_HEADER,
      data: toFormParams({ dictType }),
    }),
  refreshAllCache: () => request<null>({ url: '/systems/sysDict/refreshAllCache', method: 'POST' }),
}

export const logApi = {
  list: (params: OperationLogQueryVO) =>
    request<PageResult<OperationLogItem>>({ url: '/systems/sysOperationLog/list', params }),
  /** Elasticsearch 全文检索（返回带 highlights 与 score 的分页结果） */
  search: (params: OperationLogSearchVO) =>
    request<PageResult<OperationLogSearchResultVO>>({ url: '/systems/sysOperationLog/search', params }),
  /** 从 MySQL 批量同步近 days 天历史日志到 ES，返回同步条数；days=0 表示全部 */
  sync: (days = 90) =>
    request<number>({ url: '/systems/sysOperationLog/sync', method: 'POST', params: { days } }),
  export: (params: OperationLogQueryVO) =>
    downloadFile({
      url: '/systems/sysOperationLog/export',
      method: 'GET',
      params,
      fileName: i18n.global.t('log.exportFileName'),
    }),
}

/** 通知公告（经网关 /api/notices/** 转发至 simple-notice 服务） */
export const noticeApi = {
  create: (data: NoticeSaveVO) =>
    request<LongId>({ url: '/notices/notice/create', method: 'POST', data }),
  update: (data: NoticeSaveVO) =>
    request<null>({ url: '/notices/notice/update', method: 'POST', data }),
  remove: (id: LongId) =>
    request<null>({ url: '/notices/notice/remove', method: 'DELETE', params: { id } }),
  publish: (id: LongId) =>
    request<string>({ url: '/notices/notice/publish', method: 'POST', params: { id } }),
  revoke: (id: LongId) =>
    request<null>({ url: '/notices/notice/revoke', method: 'POST', params: { id } }),
  getById: (id: LongId) =>
    request<NoticeAnnouncementDTO>({ url: '/notices/notice/getById', params: { id } }),
  list: (params: NoticeQueryVO) =>
    request<PageResult<NoticeAnnouncementDTO>>({ url: '/notices/notice/list', params }),
  stats: (id: LongId) =>
    request<NoticeStatsDTO>({ url: '/notices/notice/stats', params: { id } }),
  /** 手动重试推送失败记录；两个参数均为空时重试全部失败记录 */
  retryPush: (announcementId?: LongId, receiptId?: LongId) =>
    request<number>({ url: '/notices/notice/retryPush', method: 'POST', params: { announcementId, receiptId } }),
  myList: (params: NoticeMyQueryVO, silent = false) =>
    request<PageResult<NoticeMyItemDTO>>({ url: '/notices/notice/my/list', params, silent }),
  unreadCount: (silent = false) =>
    request<number>({ url: '/notices/notice/my/unreadCount', silent }),
  markRead: (announcementId: LongId) =>
    request<null>({ url: '/notices/notice/my/read', method: 'POST', params: { announcementId } }),
  markAllRead: () =>
    request<number>({ url: '/notices/notice/my/readAll', method: 'POST' }),
  subscriptions: () =>
    request<NoticeSubscriptionDTO[]>({ url: '/notices/notice/my/subscriptions' }),
  saveSubscriptions: (items: NoticeSubscriptionVO[]) =>
    request<null>({ url: '/notices/notice/my/subscriptions', method: 'POST', data: { items } }),
  /** SSE 长连接地址：需携带 Authorization 请求头，故使用 fetch 而非 EventSource */
  streamUrl: () => `${import.meta.env.VITE_API_BASE_URL || '/api'}/notices/notice/my/stream`,
}

/** 文件服务（经网关 /api/files/** 转发至 simple-file 服务） */
export const fileApi = {
  /** 小文件单次直传 */
  upload: (
    file: File,
    options?: { onUploadProgress?: (event: AxiosProgressEvent) => void; signal?: AbortSignal },
  ) => {
    const formData = new FormData()
    formData.append('file', file)
    return request<FileInfoDTO>({
      url: '/files/file/upload',
      method: 'POST',
      data: formData,
      timeout: 0,
      silent: true,
      onUploadProgress: options?.onUploadProgress,
      signal: options?.signal,
    })
  },
  /** 初始化或复用断点续传会话（同名同大小自动复用） */
  initUpload: (data: UploadInitVO, options?: { signal?: AbortSignal }) =>
    request<UploadInitDTO>({ url: '/files/file/upload/init', method: 'POST', data, silent: true, signal: options?.signal }),
  /** 上传单个分片，partNumber 从 1 开始 */
  uploadPart: (
    uploadId: string,
    partNumber: number,
    blob: Blob,
    options?: { onUploadProgress?: (event: AxiosProgressEvent) => void; signal?: AbortSignal },
  ) => {
    const formData = new FormData()
    formData.append('uploadId', uploadId)
    formData.append('partNumber', String(partNumber))
    formData.append('file', blob, `part-${partNumber}`)
    return request<UploadPartDTO>({
      url: '/files/file/upload/part',
      method: 'POST',
      data: formData,
      timeout: 0,
      silent: true,
      onUploadProgress: options?.onUploadProgress,
      signal: options?.signal,
    })
  },
  /** 查询已上传分片序号，供中断后仅补传缺失分片 */
  getUploadStatus: (uploadId: string, options?: { signal?: AbortSignal }) =>
    request<UploadStatusDTO>({ url: '/files/file/upload/status', params: { uploadId }, silent: true, signal: options?.signal }),
  /** 合并分片并完成上传 */
  completeUpload: (uploadId: string, options?: { signal?: AbortSignal }) =>
    request<FileInfoDTO>({ url: '/files/file/upload/complete', method: 'POST', params: { uploadId }, timeout: 0, silent: true, signal: options?.signal }),
  /** 取消上传并清理临时分片 */
  abortUpload: (uploadId: string) =>
    request<null>({ url: '/files/file/upload/abort', method: 'POST', params: { uploadId }, silent: true }),
  /** 下载文件，range 形如 bytes=0-2097151；返回原始响应以读取 206/416 与响应头 */
  download: (fileId: LongId, range?: string, options?: { signal?: AbortSignal }) =>
    request<AxiosResponse<Blob>>({
      url: `/files/file/download/${fileId}`,
      method: 'GET',
      responseType: 'blob',
      rawResponse: true,
      silent: true,
      timeout: 0,
      headers: range ? { Range: range } : undefined,
      signal: options?.signal,
    }),
  info: (fileId: LongId) => request<FileInfoDTO>({ url: `/files/file/info/${fileId}` }),
  list: (params: FileQueryVO) =>
    request<PageResult<FileInfoDTO>>({ url: '/files/file/list', params }),
  /** 获取临时下载预签名 URL（兼容后端将 URL 放在 message 而非 data 的响应） */
  presignUrl: async (fileId: LongId): Promise<string | null> => {
    const response = await request<AxiosResponse<{ data?: unknown; message?: unknown }>>({
      url: '/files/file/presignUrl',
      params: { fileId },
      rawResponse: true,
      silent: true,
    })
    const payload = response.data
    if (typeof payload?.data === 'string' && payload.data.trim()) return payload.data.trim()
    const message = payload?.message
    if (typeof message === 'string' && /^https?:\/\//i.test(message.trim())) return message.trim()
    return null
  },
  remove: (fileId: LongId) =>
    request<null>({ url: '/files/file/delete', method: 'DELETE', params: { fileId } }),
}

export { parseContentDisposition } from './request'
export * from './types'
