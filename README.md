# Admin Pro · 后台管理系统前端

基于 Vue 3 + TypeScript + Vite + Element Plus（Vue 3 版 Element UI）构建，直接对接 [c-vast/simple-cloud](https://github.com/c-vast/simple-cloud) Spring Cloud 微服务后端。包含登录认证、用户资料（详细资料、个人头像与修改密码）、用户管理、角色与按钮级权限管理、部门管理、字典管理、操作日志管理、通知公告，以及基于 MinIO 的文件上传下载与断点续传，适配桌面端与移动端。

## 启动

需先启动 `simple-cloud` 的 Nacos、Redis、MySQL、MinIO，以及 `simple-gateway`、`simple-auth`、`simple-user`、`simple-system`、`simple-notice`、`simple-file` 服务（网关默认端口 `8080`）；执行 `sql/sys_sql.sql` 初始化角色/部门/菜单管理权限（菜单 3501-3704），文件服务需先执行 `sql/file_sql.sql` 初始化 `simple_file` 库与菜单权限 3401-3404。

```bash
npm install
npm run dev
```

访问 `http://localhost:5173`，Vite 将 `/api` 代理至 `VITE_API_PROXY_TARGET`（默认 `http://localhost:8080`）。生产构建与类型检查：

```bash
npm run build
```

默认账号为后端 `simple-user` 初始化数据中的 `admin`（密码由后端数据库决定），登录后由 JWT 解析 `userId`/`sub`，并从 `/systems/sysPermission/getUserPermissions` 加载角色编码、按钮权限与菜单树。

## 后端对接映射

网关路由（`simple-gateway/application.yml`）通过 `StripPrefix=2` 将 `/api/users/**`、`/api/auths/**`、`/api/systems/**` 转发至对应服务。后端 `ResponseResultHandler` 将业务数据统一包装为 `{ success, code, message, data, timestamp }`，前端 `src/api/request.ts` 自动拆包；`code=0` 为成功，`2001/2003` 触发重新登录，`2004` 为无权限。

| 功能 | 方法 | 网关路径 |
| --- | --- | --- |
| 登录（form 参数） | POST | `/api/auths/auth/login` |
| 刷新令牌 | POST | `/api/auths/auth/refreshToken` |
| 用户详情 | GET | `/api/users/user/detail?id=` |
| 用户权限聚合 | GET | `/api/systems/sysPermission/getUserPermissions?userId=` |
| 修改当前用户密码 | POST | `/api/users/user/changePassword` |
| 用户分页查询 | GET | `/api/users/user/listUsers?page=&size=&username=&nickname=&mobile=&email=&enable=&deptId=` |
| 新增用户（含部门、角色及角色-部门关联） | POST | `/api/users/user/add`（`UserAddVO` 携带 `deptId`、`roleIds`） |
| 编辑用户（含所属部门） | POST | `/api/users/user/update`（`UserUpdateVO` 携带 `deptId`） |
| 启用/禁用用户 | POST | `/api/users/user/updateEnable?id=&enable=` |
| 删除用户 | DELETE | `/api/users/user/remove?id=` |
| 管理员重置密码 | POST | `/api/users/user/resetPassword` |
| 角色列表 / 新增 / 编辑 / 删除 | GET / POST / POST / DELETE | `/api/systems/sysRole/listAll`、`/save`、`/update`、`/remove` |
| 角色分配菜单按钮 / 用户 | POST | `/api/systems/sysRole/assignMenus`、`/assignUsers` |
| 角色已分配菜单 / 用户 | GET | `/api/systems/sysRole/listMenuIdsByRoleId`、`/listUsersByRoleId` |
| 角色数据权限部门分配 / 已分配部门 | POST / GET | `/api/systems/sysRole/assignDepts`、`/listDeptIdsByRoleId`（新增/编辑角色时同步调用） |
| 菜单权限树 / 新增 / 编辑 / 删除 | GET / POST / POST / DELETE | `/api/systems/sysMenu/listTree`、`/save`、`/update`、`/remove` |
| 部门树 / 详情 / 新增 / 编辑 / 删除 / 存在性校验 | GET / POST / POST / DELETE / GET | `/api/systems/sysDept/listTree`、`/getById`、`/save`、`/update`、`/remove`、`/listExistingIds` |
| 字典查询 / 按类型分组 / 翻译 | GET / POST | `/api/systems/sysDict/listAll`、`/listByType`、`/listGroupByType`、`/translate` |
| 字典新增 / 编辑 / 删除 / 批量新增 | POST / DELETE | `/api/systems/sysDict/save`、`/update`、`/remove`、`/batchSave` |
| 刷新字典缓存（指定类型 / 全部） | POST | `/api/systems/sysDict/refreshCache`、`/refreshAllCache` |
| 批量启用禁用 / 批量删除用户 | POST / DELETE | `/api/users/user/batchUpdateEnable`、`/batchRemove` |
| 用户导入 / 导出（按当前查询条件）/ 导入模板 | POST / GET | `/api/users/user/import`、`/export`、`/importTemplate` |
| 操作审计日志分页 / 导出 | GET | `/api/systems/sysOperationLog/list`、`/export` |
| 操作日志 Elasticsearch 全文检索 | GET | `/api/systems/sysOperationLog/search?keyword=&page=&size=&module=&success=&startTime=&endTime=&sortBy=` |
| 同步历史操作日志到 Elasticsearch | POST | `/api/systems/sysOperationLog/sync?days=90` |
| 文件单次直传 | POST | `/api/files/file/upload`（multipart `file`） |
| 断点续传初始化/复用会话 | POST | `/api/files/file/upload/init`（JSON `UploadInitVO`） |
| 上传单个分片 | POST | `/api/files/file/upload/part?uploadId=&partNumber=`（multipart `file`） |
| 查询分片续传进度 | GET | `/api/files/file/upload/status?uploadId=` |
| 合并分片完成上传 | POST | `/api/files/file/upload/complete?uploadId=` |
| 取消上传并清理临时分片 | POST | `/api/files/file/upload/abort?uploadId=` |
| 文件下载（支持 `Range`） | GET | `/api/files/file/download/{fileId}` |
| 临时下载预签名 URL | GET | `/api/files/file/presignUrl?fileId=` |
| 文件元数据 / 分页列表 / 删除 | GET / GET / DELETE | `/api/files/file/info/{fileId}`、`/api/files/file/list?keyword=&page=&size=`、`/api/files/file/delete?fileId=` |
| 上传当前用户头像（multipart `file`） | POST | `/api/users/user/avatar` |
| 读取指定用户头像图片 | GET | `/api/users/user/avatar/{userId}?fileId={avatarFileId}` |
| 删除当前用户头像 | DELETE | `/api/users/user/avatar` |

分页使用 MyBatis-Plus `Page` 的 `page`/`size` 入参及 `records`/`total` 返回结构。角色、菜单权限树、部门树与字典列表后端未提供分页接口，前端在 `listAll`/`listTree`/`listGroupByType` 结果上做本地筛选与分页；操作日志页面默认使用 Elasticsearch 全文检索（`OperationLogSearchVO` 支持 `keyword`、`sortBy=time|score` 及结构化筛选，结果含 `highlights` 高亮片段与 `score` 相关度），可切换至数据库列表模式（无删除/清空，支持查看、筛选与导出），ES 未启用或检索失败时可一键回退。历史同步与检索接口均需 `system:operationLog:list` 权限，Excel 导出与模板下载统一走 `src/api/request.ts` 的 `downloadFile`，复用 `Authorization` 令牌与错误码处理。

## 文件服务对接（simple-file）

对接 `simple-cloud` 最新提交 `6edc991`（`feat(file): 新增基于 MinIO 的文件服务模块`），对应后端 `simple-service/simple-file`（8093），网关路由 `/api/files/**` 经 `StripPrefix=2` 转发。

- **上传**：`src/utils/fileTransfer.ts` 的 `UploadTask` 在文件超过 10MB 时自动进入分片断点续传，也可通过「分片续传」按钮强制分片；分片大小以 `/upload/init` 返回的 `partSize` 为准（后端默认 10MB，由 MinIO `composeObject` 合并要求决定），最后一片为剩余字节。初始化时后端对同一用户、同名同大小文件自动复用未过期会话，前端依据 `uploadedParts` 或 `/upload/status` 仅补传缺失分片，支持暂停、继续、取消及单片失败自动重试（最多 3 次）；取消时调用 `/upload/abort` 清理临时分片。小文件走 `/upload` 单次直传。
- **下载**：`DownloadTask` 按 2MB 分块发送 `Range: bytes=start-end`，支持 `206 Partial Content` 续传、暂停、恢复与取消，使用响应头 `Content-Disposition`（含 `filename*=UTF-8''`）确定文件名；`416` 返回友好提示。列表中的「预签名链接」调用 `/presignUrl` 并复制到剪贴板。
- **传输任务**：页面展示上传与下载任务的实时进度、分片数与状态，暂停后可继续，失败后可续传重试，并可清空已结束任务。
- **权限码**：`file:file:list`（页面路由）、`file:file:upload`、`file:file:download`、`file:file:remove`，与 `sql/file_sql.sql` 中菜单 3401-3404 一致。

## 用户头像

对接 `simple-cloud` 提交 `57167b6`（`feat(user): 实现用户头像上传、获取与删除功能`）。头像文件存储于 `simple-file`（MinIO），`t_user` 仅保存 `avatar_file_id`；用户详情、用户列表与导出接口返回的 `UserDetailDTO` 包含 `avatarFileId` 与 `avatarUrl`（`/api/users/user/avatar/{userId}?fileId={avatarFileId}`，`fileId` 用于避免浏览器缓存旧图）。

- **用户资料**：`/profile` 页面合并展示账号详细资料、个人头像上传/更换/删除与密码修改；顶部用户菜单也统一跳转至该页。前端按后端规则预校验 MIME（`png/jpeg/gif/webp/bmp`）与 2MB 上限（`user.avatar.max-size`）；超过 `spring.servlet.multipart` 上限时后端返回 413，`src/api/request.ts` 统一提示。旧路径 `/profile/avatar` 与 `/profile/password` 保留重定向至 `/profile`。
- **鉴权读取**：`/api/users/user/avatar/{userId}` 需要登录态且无需 `file:file:download` 权限，因此 `src/components/UserAvatar.vue` 通过 `userApi.getAvatar` 携带 `Authorization` 请求图片字节并转为 Blob URL，失败或无头像时回退为昵称首字；顶部栏、用户资料页与用户管理列表均复用该组件。
- **状态同步**：上传成功后 `useUserStore.uploadAvatar` 以返回的用户详情刷新 `userInfo`（含 `avatarFileId`/`avatarUrl`），删除后 `useUserStore.deleteAvatar` 清除本地头像字段，与后端 Redis 用户缓存刷新保持一致。

## 按钮级权限

对接 `simple-cloud` 最新提交 `fe4f1309`（`feat(auth): 添加角色部门菜单管理模块权限控制`）。后端 `PermissionAspect` 按 `@RequirePermission` 校验网关透传的 `X-Permissions`，超管通配权限为 `*:*:*`。前端 `useUserStore.hasPermission()` 采用相同规则（数组表示任一匹配），菜单由路由 `meta.permission` 控制，按钮通过 `v-permission` 指令或 `hasPermission` 控制。权限码与 `sql/sys_sql.sql` 的 `t_sys_menu` 初始化菜单一一对应：

- 用户（菜单 3101-3107）：`system:user:list`、`system:user:save`、`system:user:update`、`system:user:resetPassword`、`system:user:remove`、`system:user:import`、`system:user:export`
- 角色（菜单 3501-3507）：`system:role:list`、`system:role:save`、`system:role:update`、`system:role:remove`、`system:role:assignUsers`、`system:role:assignMenus`、`system:role:assignDepts`
- 部门（菜单 3601-3604）：`system:dept:list`、`system:dept:save`、`system:dept:update`、`system:dept:remove`
- 菜单管理（菜单 3701-3704）：`system:menu:list`、`system:menu:save`、`system:menu:update`、`system:menu:remove`
- 日志：`system:operationLog:list`、`system:operationLog:export`
- 文件：`file:file:list`、`file:file:upload`、`file:file:download`、`file:file:remove`
- 字典：`system:dict:list`、`system:dict:translate`、`system:dict:save`、`system:dict:update`、`system:dict:remove`、`system:dict:refresh`
- 超管通配：`*:*:*`

`SysRoleController` / `SysDeptController` / `SysMenuController` 的所有接口均已加 `@RequirePermission`，上述按钮权限同时在前后端生效。后端部分查询接口支持备选权限（如 `sysDept/listTree` 接受 `system:user:list`、`sysRole/listAll` 接受 `system:user:list`），而 `sysMenu/listTree` 仅接受 `system:menu:list`；因此角色页按权限按需加载菜单树与部门树，菜单/数据部门分配按钮同时校验读取权限，避免非超管触发 2004。权限管理页路由为 `/system/permission`（权限码 `system:menu:list`），同时兼容后端菜单路径 `/system/menu` 重定向。

## 国际化

项目基于 `vue-i18n`（Composition API 模式）实现中英文切换，内置 `zh-CN` 与 `en-US` 两套语言包，位于 `src/locales/`。登录页右上角语言下拉可实时切换界面文案、路由标题、Element Plus 组件（含分页、日期选择器与 `ElMessage`/`ElMessageBox` 等命令式组件）语言，并将选择持久化到 `localStorage`（`simple-cloud-locale`）；首次访问时根据浏览器语言自动选择，非中文环境默认英文。新增文案时请同时在 `zh-CN.ts` 和 `en-US.ts` 中补充对应 key（`en-US.ts` 通过 `typeof zhCN` 做类型约束以保证 key 一致）。

后端对接：`simple-cloud` 最新提交 `56930f43`（`feat(i18n)`）按 `lang` 查询参数 > `X-Lang` 请求头 > `Accept-Language` 协商语言（默认 `zh-CN`，归一化为 `zh-CN` / `en-US`，并回写 `Content-Language`）。`src/api/request.ts` 的请求拦截器在所有请求（含 Excel 下载）中统一透传 `lang` 参数与 `X-Lang` 头，使后端校验提示、错误码消息及业务消息随所选语言返回；调用方显式传入的 `lang` 参数优先。

## 目录结构

```text
src/
├── api/            # 请求封装、接口与 DTO/VO 类型（按 simple-cloud 网关路由划分）
├── components/     # 通用分页与用户头像组件
├── directives/     # v-permission 按钮级权限指令
├── layout/         # 响应式布局（侧边栏、顶栏、移动端抽屉）
├── locales/        # vue-i18n 实例、zh-CN / en-US 语言包与 Element Plus 语言映射
├── router/         # 路由与登录/权限守卫
├── stores/         # Pinia 用户态（JWT 解析、权限集合）与布局态
├── styles/         # 全局样式与 Element Plus 主题变量
├── utils/          # 日期格式化、JWT 解析、分片上传与 Range 断点下载引擎
└── views/          # 登录、工作台、用户资料、系统管理、通知公告、文件管理、错误页
```
