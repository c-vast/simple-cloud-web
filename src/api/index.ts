import { i18n } from '@/locales'
import { downloadFile, request, toFormParams } from './request'
import type {
  ChangePasswordVO,
  DictGroupResult,
  LoginParams,
  LoginResultDTO,
  LongId,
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
}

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

export const permissionApi = {
  listTree: () => request<SysMenuDTO[]>({ url: '/systems/sysMenu/listTree' }),
  getById: (id: LongId) => request<SysMenuDTO>({ url: '/systems/sysMenu/getById', params: { id } }),
  save: (data: SysMenuVO) => request<null>({ url: '/systems/sysMenu/save', method: 'POST', data }),
  update: (data: SysMenuVO) => request<null>({ url: '/systems/sysMenu/update', method: 'POST', data }),
  remove: (id: LongId) => request<null>({ url: '/systems/sysMenu/remove', method: 'DELETE', params: { id } }),
}

/** 部门管理（后端 SysDeptController 未加 @RequirePermission，前端按 system:dept:* 控制） */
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

export * from './types'
