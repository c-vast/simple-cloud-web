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
  /** 头像文件ID（关联 simple_file.t_file_info.id） */
  avatarFileId?: LongId | null
  /** 头像访问路径：/api/users/user/avatar/{userId}?fileId={avatarFileId} */
  avatarUrl?: string | null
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

/** 通知公告分类（对应 NoticeCategory） */
export type NoticeCategory = 'SYSTEM' | 'BUSINESS' | 'MAINTENANCE' | 'SECURITY' | 'ACTIVITY'

/** 推送渠道（对应 NoticeChannel） */
export type NoticeChannel = 'IN_APP' | 'EMAIL' | 'SMS'

/** 优先级：1紧急 2重要 3普通 4低（对应 NoticePriority） */
export type NoticePriority = 1 | 2 | 3 | 4

/** 发布范围：ALL全员 USER指定用户 ROLE角色分组 DEPT部门分组 */
export type NoticeScopeType = 'ALL' | 'USER' | 'ROLE' | 'DEPT'

/** 公告生命周期状态（对应 NoticeStatus） */
export type NoticeStatus = 'DRAFT' | 'SCHEDULED' | 'PUBLISHED' | 'REVOKED' | 'EXPIRED'

/** 单条送达记录的推送状态（对应 PushStatus） */
export type PushStatus = 0 | 1 | 2 | 3 | 4

/** 管理端公告视图（NoticeAnnouncementDTO） */
export interface NoticeAnnouncementDTO {
  id: LongId
  title: string
  content: string
  category: NoticeCategory
  categoryLabel?: string
  priority: NoticePriority
  priorityLabel?: string
  scopeType: NoticeScopeType
  scopeTargets?: LongId[]
  channels: NoticeChannel[]
  status: NoticeStatus
  statusLabel?: string
  pinned?: number
  effectiveStart?: string | null
  effectiveEnd?: string | null
  publishTime?: string | null
  publisherId?: LongId | null
  publisherName?: string
  targetCount?: number
  createTime?: string
  updateTime?: string
}

/** 用户端「我的公告」条目（NoticeMyItemDTO） */
export interface NoticeMyItemDTO {
  receiptId: LongId
  announcementId: LongId
  title: string
  content: string
  category: NoticeCategory
  categoryLabel?: string
  priority: NoticePriority
  priorityLabel?: string
  pinned?: number
  channels?: NoticeChannel[]
  effectiveStart?: string | null
  effectiveEnd?: string | null
  publishTime?: string | null
  /** 0未读 1已读 */
  readStatus: number
  readTime?: string | null
  pushStatus?: PushStatus
}

/** 公告送达、已读与推送统计（NoticeStatsDTO） */
export interface NoticeStatsDTO {
  announcementId: LongId
  targetCount: number
  readCount: number
  unreadCount: number
  pushSuccessCount: number
  pushFailedCount: number
  pushExhaustedCount: number
  pushSkippedCount: number
}

/** 用户通知订阅偏好（NoticeSubscriptionDTO） */
export interface NoticeSubscriptionDTO {
  category: string
  categoryLabel: string
  enabled: boolean
  inApp: boolean
  email: boolean
  sms: boolean
  /** CUSTOM：用户显式配置；DEFAULT：系统默认偏好 */
  source?: 'CUSTOM' | 'DEFAULT'
}

/** 订阅偏好保存项（NoticeSubscriptionVO） */
export interface NoticeSubscriptionVO {
  category: string
  enabled: boolean
  inApp: boolean
  email: boolean
  sms: boolean
}

/** SSE 实时推送事件（NoticeRealtimeEventDTO） */
export interface NoticeRealtimeEventDTO {
  eventType: 'PUSH' | 'REVOKE'
  announcementId: LongId
  /** 目标用户ID，null 表示广播 */
  userId?: LongId | null
  title: string
  summary?: string
  category?: NoticeCategory
  priority?: NoticePriority
  publishTime?: string
  timestamp?: string
}

/** 管理端公告分页检索条件（NoticeQueryVO） */
export interface NoticeQueryVO {
  page?: number
  size?: number
  keyword?: string
  category?: NoticeCategory | ''
  priority?: NoticePriority | ''
  status?: NoticeStatus | ''
  scopeType?: NoticeScopeType | ''
  publisherId?: LongId
  startTime?: string
  endTime?: string
}

/** 用户端「我的公告」分页检索条件（NoticeMyQueryVO） */
export interface NoticeMyQueryVO {
  page?: number
  size?: number
  keyword?: string
  category?: NoticeCategory | ''
  /** 0未读 1已读 */
  readStatus?: number | ''
  history?: boolean
  startTime?: string
  endTime?: string
}

/** 公告新增/编辑请求（NoticeSaveVO） */
export interface NoticeSaveVO {
  id?: LongId
  title: string
  content: string
  category: NoticeCategory
  priority: NoticePriority
  scopeType: NoticeScopeType
  scopeTargets?: LongId[]
  channels: NoticeChannel[]
  pinned?: number
  /** 生效开始时间，毫秒时间戳；为空表示发布后立即生效 */
  effectiveStart?: number | null
  /** 生效结束时间，毫秒时间戳；为空表示长期有效 */
  effectiveEnd?: number | null
}

/** 文件元数据（FileInfoDTO） */
export interface FileInfoDTO {
  id: LongId
  originalName: string
  contentType?: string | null
  fileSize: number
  etag?: string | null
  uploaderId?: LongId | null
  uploaderName?: string | null
  createTime?: string | null
  /** 下载路径：/api/files/file/download/{id} */
  downloadUrl?: string
}

/** 文件分页查询条件 */
export interface FileQueryVO {
  keyword?: string
  page?: number
  size?: number
}

/** 断点续传初始化请求（UploadInitVO） */
export interface UploadInitVO {
  fileName: string
  fileSize: number
  contentType?: string
}

/** 断点续传初始化响应（UploadInitDTO） */
export interface UploadInitDTO {
  uploadId: string
  fileId: LongId
  partSize: number
  partCount: number
  /** 服务端已确认上传的分片序号（从 1 开始） */
  uploadedParts: number[]
  expireTime?: string | null
  /** true 表示复用了同名同大小且未过期的上传会话 */
  resumed?: boolean
}

/** 单个分片上传响应（UploadPartDTO） */
export interface UploadPartDTO {
  uploadId: string
  partNumber: number
  partSize: number
  etag?: string
  uploaded?: boolean
}

/** 断点续传进度（UploadStatusDTO） */
export interface UploadStatusDTO {
  uploadId: string
  originalName: string
  totalSize: number
  partSize: number
  partCount: number
  uploadedParts: number[]
  uploadedSize: number
  completed: boolean
  /** UPLOADING 上传中 / COMPLETED 已完成 / ABORTED 已取消 / EXPIRED 已过期 */
  status: 'UPLOADING' | 'COMPLETED' | 'ABORTED' | 'EXPIRED'
  expireTime?: string | null
  /** 合并完成后返回的文件 ID */
  fileId?: LongId | null
}
