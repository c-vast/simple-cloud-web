/** 后端 Java Long ID：超过 JS 安全整数范围时按字符串传输，避免精度丢失 */
export type LongId = number | string

/** simple-cloud 统一响应包装（simple-common-web Result / gateway Result） */
export interface ApiResult<T = unknown> {
  success: boolean
  code: number
  message: string
  data: T
  timestamp?: number
}

/** MyBatis-Plus Page 序列化结构 */
export interface PageResult<T> {
  records: T[]
  total: number
  size: number
  current: number
  pages: number
}

export interface LoginParams {
  username: string
  password: string
}

export interface LoginResultDTO {
  accessToken: string
  refreshToken: string
}

export interface UserDetailDTO {
  id: LongId
  username: string
  nickname: string
  email: string
  mobile: string
  enable: number
  /** 所属部门ID（t_user.dept_id） */
  deptId?: LongId | null
  createTime?: string
  updateTime?: string
}

export interface UserQueryVO {
  username?: string
  nickname?: string
  mobile?: string
  email?: string
  enable?: number | string
  /** 按所属部门精确筛选，同时适用于 listUsers 与 export */
  deptId?: LongId
  page?: number
  size?: number
}

export interface UserRegisterVO {
  username: string
  password: string
  nickname: string
  email: string
  mobile: string
}

/** 添加用户请求（同步建立用户-部门、用户-角色，并为所选角色追加角色-部门关联） */
export interface UserAddVO extends UserRegisterVO {
  deptId?: LongId | null
  roleIds?: LongId[]
}

export interface UserUpdateVO {
  id: LongId
  nickname: string
  email: string
  mobile: string
  enable?: number
  /** 所属部门ID，后端会校验部门存在性 */
  deptId?: LongId | null
}

export interface ChangePasswordVO {
  oldPassword: string
  newPassword: string
}

export interface ResetPasswordVO {
  userId: LongId
  newPassword: string
}

export interface SysRoleDTO {
  id: LongId
  roleName: string
  roleCode: string
  sortNo: number
  status: number
  remark: string
  createTime?: string
  updateTime?: string
}

export interface SysRoleVO {
  id?: LongId
  roleName: string
  roleCode: string
  sortNo?: number
  status?: number
  remark?: string
}

export interface RoleAssignVO {
  roleId: LongId
  userIds?: LongId[]
  menuIds?: LongId[]
  deptIds?: LongId[]
}

/** 按角色追加部门关联（后端内部 Feign 契约，由 user/add 服务端自动触发） */
export interface DeptRoleAssignVO {
  roleIds: LongId[]
  deptId: LongId
}

export interface SysMenuDTO {
  id: LongId
  type: number // 1目录 2菜单 3按钮
  parentId: LongId
  name: string
  path?: string
  component?: string
  permission?: string
  icon?: string
  sortNo: number
  hidden: number
  status: number
  children?: SysMenuDTO[]
}

export interface SysMenuVO {
  id?: LongId
  type: number
  parentId?: LongId
  name: string
  path?: string
  component?: string
  permission?: string
  icon?: string
  sortNo?: number
  hidden?: number
  status?: number
}

export interface UserPermissionDTO {
  userId: LongId
  roleCodes: string[]
  permissions: string[]
  menus: SysMenuDTO[]
}

export interface OperationLogItem {
  id: LongId
  operatorId: LongId
  operator: string
  ip: string
  method: string
  uri: string
  module: string
  action: string
  params: string
  success: boolean
  error: string
  costMs: number
  createTime: string
}

export interface OperationLogQueryVO {
  page?: number
  size?: number
  operatorId?: LongId
  operator?: string
  module?: string
  action?: string
  uri?: string
  ip?: string
  success?: boolean | string
  startTime?: string
  endTime?: string
}

/** Elasticsearch 全文检索条件（继承 OperationLogQueryVO，增加 keyword 与 sortBy） */
export interface OperationLogSearchVO extends OperationLogQueryVO {
  keyword?: string
  /** time=按操作时间倒序（默认），score=按相关度倒序 */
  sortBy?: 'time' | 'score'
}

/** Elasticsearch 全文检索结果：字段名 -> 高亮片段（<em>命中词</em>）及相关度得分 */
export interface OperationLogSearchResultVO extends OperationLogItem {
  highlights?: Record<string, string[]>
  score?: number | null
}

/** 部门信息（树形结构，parentId=0 为顶级） */
export interface SysDeptDTO {
  id: LongId
  parentId: LongId
  deptName: string
  sortNo?: number
  leader?: string
  phone?: string
  status?: number
  createTime?: string
  updateTime?: string
  children?: SysDeptDTO[]
}

export interface SysDeptVO {
  id?: LongId
  parentId?: LongId
  deptName: string
  sortNo?: number
  leader?: string
  phone?: string
  status?: number
}

/** 字典项：同一 dictType 下 dictCode 唯一，status=1 正常、0 停用 */
export interface SysDictDTO {
  id: LongId
  dictType: string
  dictCode: string
  dictName: string
  dictValue?: string
  sortNo?: number
  status?: number
  remark?: string
  createTime?: string
  updateTime?: string
}

export interface SysDictVO {
  id?: LongId
  dictType: string
  dictCode: string
  dictName: string
  dictValue?: string
  sortNo?: number
  status?: number
  remark?: string
}

export type DictGroupResult = Record<string, SysDictDTO[]>
