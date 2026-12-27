<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import {
  deptApi,
  roleApi,
  userApi,
  type LongId,
  type SysDeptDTO,
  type SysRoleDTO,
  type UserAddVO,
  type UserDetailDTO,
  type UserQueryVO,
  type UserUpdateVO,
} from '@/api'
import Pagination from '@/components/Pagination.vue'
import { useUserStore } from '@/stores/user'
import { formatDateTime } from '@/utils/format'
import { buildDeptNameMap, uniqueIds, verifyExistingDeptIds } from '@/utils/dept'

const userStore = useUserStore()
const loading = ref(false)
const submitting = ref(false)
const loadError = ref('')
const list = ref<UserDetailDTO[]>([])
const total = ref(0)
const roleOptions = ref<SysRoleDTO[]>([])
const deptTree = ref<SysDeptDTO[]>([])
const deptNameMap = computed(() => buildDeptNameMap(deptTree.value))
const selectedIds = ref<LongId[]>([])
const batchLoading = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)

const query = reactive({
  field: 'username',
  keyword: '',
  enable: '' as '' | 0 | 1 | undefined,
  deptId: undefined as LongId | undefined,
  page: 1,
  size: 10,
})

const canCreate = computed(() => userStore.hasPermission('system:user:save'))
const canUpdate = computed(() => userStore.hasPermission('system:user:update'))
const canRemove = computed(() => userStore.hasPermission('system:user:remove'))
const canResetPassword = computed(() => userStore.hasPermission('system:user:resetPassword'))
const canImport = computed(() => userStore.hasPermission('system:user:import'))
const canExport = computed(() => userStore.hasPermission('system:user:export'))

/** 构造与后端 UserQueryVO 一致的查询条件，列表与导出共用 */
function buildQueryParams(withPaging: boolean): UserQueryVO {
  const params: Record<string, string | number | undefined> = {}
  if (withPaging) {
    params.page = query.page
    params.size = query.size
  }
  if (query.enable !== '' && query.enable !== undefined && query.enable !== null) {
    const enable = Number(query.enable)
    if (Number.isFinite(enable)) params.enable = enable
  }
  if (query.keyword) params[query.field] = query.keyword
  if (query.deptId !== undefined && query.deptId !== null && query.deptId !== '') {
    params.deptId = query.deptId
  }
  return params as UserQueryVO
}

async function loadList() {
  loading.value = true
  loadError.value = ''
  try {
    const res = await userApi.list(buildQueryParams(true))
    list.value = res.records ?? []
    total.value = res.total ?? 0
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : '加载用户列表失败'
  } finally {
    loading.value = false
  }
}

async function loadRoles() {
  try {
    roleOptions.value = (await roleApi.listAll()) ?? []
  } catch {
    roleOptions.value = []
  }
}

async function loadDepts() {
  try {
    deptTree.value = (await deptApi.listTree()) ?? []
  } catch {
    deptTree.value = []
  }
}

function handleSearch() {
  query.page = 1
  void loadList()
}

function handleReset() {
  query.field = 'username'
  query.keyword = ''
  query.enable = ''
  query.deptId = undefined
  query.page = 1
  void loadList()
}

// ---- 新增 / 编辑用户 ----
const dialogVisible = ref(false)
const dialogTitle = ref('新增用户')
const editingId = ref<LongId | null>(null)
const originalDeptId = ref<LongId | null>(null)
const formRef = ref<FormInstance>()
const form = reactive({
  username: '',
  password: '',
  nickname: '',
  email: '',
  mobile: '',
  enable: 1,
  deptId: null as LongId | null,
  roleIds: [] as LongId[],
})

const rules: FormRules = {
  username: [
    { required: true, message: '请输入用户名', trigger: 'blur' },
    { min: 3, max: 20, message: '长度在 3 到 20 个字符', trigger: 'blur' },
  ],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }],
  nickname: [{ required: true, message: '请输入昵称', trigger: 'blur' }],
  email: [
    { required: true, message: '请输入邮箱', trigger: 'blur' },
    { type: 'email', message: '请输入正确的邮箱地址', trigger: 'blur' },
  ],
  mobile: [
    { required: true, message: '请输入手机号', trigger: 'blur' },
    { pattern: /^1[3-9]\d{9}$/, message: '请输入正确的手机号', trigger: 'blur' },
  ],
}

function openCreate() {
  editingId.value = null
  originalDeptId.value = null
  dialogTitle.value = '新增用户'
  Object.assign(form, {
    username: '',
    password: '',
    nickname: '',
    email: '',
    mobile: '',
    enable: 1,
    deptId: null,
    roleIds: [],
  })
  formRef.value?.clearValidate()
  dialogVisible.value = true
  void loadDepts()
}

function openEdit(row: UserDetailDTO) {
  editingId.value = row.id
  originalDeptId.value = row.deptId ?? null
  dialogTitle.value = `编辑用户 · ${row.username}`
  Object.assign(form, {
    username: row.username,
    password: '',
    nickname: row.nickname,
    email: row.email,
    mobile: row.mobile,
    enable: row.enable,
    deptId: row.deptId ?? null,
    roleIds: [],
  })
  formRef.value?.clearValidate()
  dialogVisible.value = true
  void loadDepts()
}

/** 通过后端 listExistingIds 校验所填部门；未选择部门时返回 null */
async function resolveDeptId(deptId: LongId | null): Promise<LongId | null> {
  if (deptId === null || deptId === undefined || deptId === '') return null
  const existing = await verifyExistingDeptIds([deptId])
  if (!existing.has(String(deptId))) {
    throw new Error('所选部门不存在或已被删除，请重新选择')
  }
  return deptId
}

async function handleSubmit() {
  if (!formRef.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  submitting.value = true
  try {
    if (editingId.value === null) {
      const deptId = await resolveDeptId(form.deptId)
      const roleIds = uniqueIds(form.roleIds)
      const payload: UserAddVO = {
        username: form.username,
        password: form.password,
        nickname: form.nickname,
        email: form.email,
        mobile: form.mobile,
        deptId,
        roleIds,
      }
      await userApi.create(payload)
      ElMessage.success('添加用户成功')
    } else {
      let deptId = await resolveDeptId(form.deptId)
      // 后端 updateById 忽略 null 字段，清空选择时保留原部门，避免前后端关联不一致
      if (deptId === null && originalDeptId.value !== null) deptId = originalDeptId.value
      const payload: UserUpdateVO = {
        id: editingId.value,
        nickname: form.nickname,
        email: form.email,
        mobile: form.mobile,
        enable: form.enable,
        ...(deptId !== null ? { deptId } : {}),
      }
      await userApi.update(payload)
      ElMessage.success('更新用户成功')
    }
    dialogVisible.value = false
    await loadList()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '保存失败')
  } finally {
    submitting.value = false
  }
}

async function handleToggleEnable(row: UserDetailDTO) {
  const nextEnable = row.enable === 1 ? 0 : 1
  try {
    await userApi.updateEnable(row.id, nextEnable)
    ElMessage.success(nextEnable === 1 ? '已启用该用户' : '已禁用该用户')
    await loadList()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '操作失败')
  }
}

async function handleDelete(row: UserDetailDTO) {
  try {
    await ElMessageBox.confirm(`确定要删除用户「${row.nickname} (${row.username})」吗？`, '删除用户', {
      type: 'warning',
      confirmButtonText: '确定删除',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  try {
    await userApi.remove(row.id)
    ElMessage.success('删除成功')
    if (list.value.length === 1 && query.page > 1) query.page--
    await loadList()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '删除失败')
  }
}

// ---- 重置密码 ----
const resetVisible = ref(false)
const resetTarget = ref<UserDetailDTO | null>(null)
const resetFormRef = ref<FormInstance>()
const resetForm = reactive({ newPassword: '' })
const resetRules: FormRules = {
  newPassword: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    { min: 6, message: '密码长度不能少于 6 位', trigger: 'blur' },
  ],
}

function openResetPassword(row: UserDetailDTO) {
  resetTarget.value = row
  resetForm.newPassword = ''
  resetFormRef.value?.clearValidate()
  resetVisible.value = true
}

async function handleResetPassword() {
  if (!resetTarget.value || !resetFormRef.value) return
  const valid = await resetFormRef.value.validate().catch(() => false)
  if (!valid) return
  submitting.value = true
  try {
    await userApi.resetPassword({ userId: resetTarget.value.id, newPassword: resetForm.newPassword })
    ElMessage.success('密码重置成功')
    resetVisible.value = false
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '重置密码失败')
  } finally {
    submitting.value = false
  }
}

// ---- 批量操作与 Excel 导入导出 ----
function handleSelectionChange(rows: UserDetailDTO[]) {
  selectedIds.value = rows.map((row) => row.id)
}

async function handleBatchEnable(enable: number) {
  if (!selectedIds.value.length) return
  try {
    await ElMessageBox.confirm(
      `确定要${enable === 1 ? '启用' : '禁用'}已选的 ${selectedIds.value.length} 个用户吗？`,
      '批量操作',
      { type: 'warning', confirmButtonText: '确定', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  batchLoading.value = true
  try {
    await userApi.batchUpdateEnable(selectedIds.value, enable)
    ElMessage.success(`已${enable === 1 ? '启用' : '禁用'} ${selectedIds.value.length} 个用户`)
    selectedIds.value = []
    await loadList()
  } catch {
    // 请求拦截器已统一提示错误
  } finally {
    batchLoading.value = false
  }
}

async function handleBatchRemove() {
  if (!selectedIds.value.length) return
  try {
    await ElMessageBox.confirm(
      `确定要删除已选的 ${selectedIds.value.length} 个用户吗？该操作不可恢复。`,
      '批量删除',
      { type: 'warning', confirmButtonText: '确定删除', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  const removedCount = selectedIds.value.length
  batchLoading.value = true
  try {
    await userApi.batchRemove(selectedIds.value)
    ElMessage.success(`已删除 ${removedCount} 个用户`)
    selectedIds.value = []
    if (list.value.length === removedCount && query.page > 1) query.page--
    await loadList()
  } catch {
    // 请求拦截器已统一提示错误
  } finally {
    batchLoading.value = false
  }
}

function handleImportClick() {
  fileInput.value?.click()
}

async function handleImportFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  batchLoading.value = true
  try {
    const message = await userApi.importUsers(file)
    ElMessage.success(message || '用户导入成功')
    await loadList()
  } catch {
    // 请求拦截器已统一提示错误
  } finally {
    batchLoading.value = false
    input.value = ''
  }
}

async function handleExport() {
  try {
    // 后端 /user/export 接收 UserQueryVO，按当前列表条件导出（含 deptId）
    await userApi.exportUsers(buildQueryParams(false))
  } catch {
    // 请求拦截器已统一提示错误
  }
}

async function handleImportTemplate() {
  try {
    await userApi.importTemplate()
  } catch {
    // 请求拦截器已统一提示错误
  }
}

onMounted(() => {
  void loadList()
  void loadRoles()
  void loadDepts()
})
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">用户管理</h1>
        <p class="page-desc">管理系统账号、所属部门、启用状态与登录密码，支持按部门等多条件分页查询</p>
      </div>
      <div class="header-actions">
        <el-button v-if="canImport" :icon="'Upload'" :loading="batchLoading" @click="handleImportClick">导入用户</el-button>
        <el-button v-if="canImport" :icon="'Download'" @click="handleImportTemplate">导入模板</el-button>
        <el-button v-if="canExport" :icon="'Download'" @click="handleExport">导出用户</el-button>
        <el-button v-if="canCreate" type="primary" :icon="'Plus'" @click="openCreate">
          新增用户
        </el-button>
      </div>
    </div>

    <input ref="fileInput" type="file" accept=".xlsx" class="hidden-input" @change="handleImportFile">

    <div class="page-card list-card">
      <div class="toolbar">
        <el-select v-model="query.field" style="width: 110px">
          <el-option label="用户名" value="username" />
          <el-option label="昵称" value="nickname" />
          <el-option label="手机号" value="mobile" />
          <el-option label="邮箱" value="email" />
        </el-select>
        <el-input
          v-model="query.keyword"
          placeholder="请输入搜索关键字"
          clearable
          style="width: 220px"
          @keyup.enter="handleSearch"
        >
          <template #prefix><el-icon><Search /></el-icon></template>
        </el-input>
        <el-select v-model="query.enable" placeholder="全部状态" clearable style="width: 120px">
          <el-option label="已启用" :value="1" />
          <el-option label="已禁用" :value="0" />
        </el-select>
        <el-tree-select
          v-model="query.deptId"
          :data="deptTree"
          :props="{ children: 'children', label: 'deptName' }"
          node-key="id"
          default-expand-all
          clearable
          placeholder="全部部门"
          style="width: 200px"
        />
        <el-button type="primary" :icon="'Search'" @click="handleSearch">查询</el-button>
        <el-button :icon="'Refresh'" @click="handleReset">重置</el-button>
        <template v-if="selectedIds.length">
          <span class="selected-hint">已选 {{ selectedIds.length }} 项</span>
          <el-button v-if="canUpdate" :loading="batchLoading" @click="handleBatchEnable(1)">批量启用</el-button>
          <el-button v-if="canUpdate" :loading="batchLoading" @click="handleBatchEnable(0)">批量禁用</el-button>
          <el-button v-if="canRemove" type="danger" :loading="batchLoading" @click="handleBatchRemove">批量删除</el-button>
        </template>
      </div>

      <el-alert v-if="loadError" :title="loadError" type="error" show-icon class="load-error">
        <template #default>
          <span>{{ loadError }}</span>
          <el-button link type="danger" @click="loadList">点击重试</el-button>
        </template>
      </el-alert>

      <div class="table-wrap">
        <el-table
          v-loading="loading"
          :data="list"
          stripe
          row-key="id"
          empty-text="暂无符合条件的用户数据"
          @selection-change="handleSelectionChange"
        >
          <el-table-column type="selection" width="46" align="center" :selectable="() => canUpdate || canRemove" />
          <el-table-column prop="id" label="ID" width="80" align="center" />
          <el-table-column prop="username" label="用户名" min-width="120" show-overflow-tooltip />
          <el-table-column prop="nickname" label="昵称" min-width="110" show-overflow-tooltip />
          <el-table-column prop="email" label="邮箱" min-width="180" show-overflow-tooltip />
          <el-table-column prop="mobile" label="手机号" min-width="130" />
          <el-table-column label="所属部门" min-width="130" show-overflow-tooltip>
            <template #default="{ row }">
              {{ row.deptId !== null && row.deptId !== undefined
                ? (deptNameMap.get(String(row.deptId)) ?? `部门 #${row.deptId}`)
                : '—' }}
            </template>
          </el-table-column>
          <el-table-column label="状态" width="96" align="center">
            <template #default="{ row }">
              <span class="status-dot" :class="row.enable === 1 ? 'status-enabled' : 'status-disabled'">
                {{ row.enable === 1 ? '启用' : '禁用' }}
              </span>
            </template>
          </el-table-column>
          <el-table-column label="创建时间" min-width="160">
            <template #default="{ row }">{{ formatDateTime(row.createTime) }}</template>
          </el-table-column>
          <el-table-column v-if="canUpdate || canRemove || canResetPassword" label="操作" width="250" fixed="right" align="center">
            <template #default="{ row }">
              <el-button v-if="canUpdate" link type="primary" :icon="'Edit'" @click="openEdit(row)">编辑</el-button>
              <el-button v-if="canUpdate" link type="warning" @click="handleToggleEnable(row)">
                {{ row.enable === 1 ? '禁用' : '启用' }}
              </el-button>
              <el-button v-if="canResetPassword" link type="primary" :icon="'Key'" @click="openResetPassword(row)">
                重置密码
              </el-button>
              <el-button v-if="canRemove" link type="danger" :icon="'Delete'" @click="handleDelete(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>

      <Pagination
        v-model:page="query.page"
        v-model:size="query.size"
        :total="total"
        @update:page="loadList"
        @update:size="handleSearch"
      />
    </div>

    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="520px" destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
        <el-form-item label="用户名" prop="username">
          <el-input v-model="form.username" placeholder="请输入用户名" :disabled="editingId !== null" />
        </el-form-item>
        <el-form-item v-if="editingId === null" label="密码" prop="password">
          <el-input v-model="form.password" type="password" show-password placeholder="请输入初始密码" />
        </el-form-item>
        <el-form-item label="昵称" prop="nickname">
          <el-input v-model="form.nickname" placeholder="请输入昵称" />
        </el-form-item>
        <el-form-item label="邮箱" prop="email">
          <el-input v-model="form.email" placeholder="name@example.com" />
        </el-form-item>
        <el-form-item label="手机号" prop="mobile">
          <el-input v-model="form.mobile" placeholder="请输入 11 位手机号" maxlength="11" />
        </el-form-item>
        <el-form-item label="所属部门" prop="deptId">
          <el-tree-select
            v-model="form.deptId"
            :data="deptTree"
            :props="{ children: 'children', label: 'deptName' }"
            node-key="id"
            default-expand-all
            :clearable="editingId === null || originalDeptId === null"
            placeholder="请选择所属部门（选填）"
            style="width: 100%"
          />
          <div v-if="editingId === null" class="form-hint">
            指定部门时，后端同步建立用户-部门关联，并向所选角色追加该部门的数据权限关联
          </div>
        </el-form-item>
        <el-form-item v-if="editingId === null" label="角色" prop="roleIds">
          <el-select v-model="form.roleIds" multiple filterable clearable placeholder="请选择角色（可多选，选填）" style="width: 100%">
            <el-option v-for="item in roleOptions" :key="item.id" :label="`${item.roleName} (${item.roleCode})`" :value="item.id" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="editingId !== null" label="状态">
          <el-radio-group v-model="form.enable">
            <el-radio :value="1">启用</el-radio>
            <el-radio :value="0">禁用</el-radio>
          </el-radio-group>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="handleSubmit">确定</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="resetVisible" :title="`重置密码 · ${resetTarget?.username ?? ''}`" width="420px" destroy-on-close>
      <el-form ref="resetFormRef" :model="resetForm" :rules="resetRules" label-width="90px">
        <el-form-item label="新密码" prop="newPassword">
          <el-input v-model="resetForm.newPassword" type="password" show-password placeholder="请输入新密码（至少 6 位）" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="resetVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="handleResetPassword">确认重置</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.header-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.hidden-input {
  display: none;
}

.selected-hint {
  font-size: 13px;
  color: var(--el-color-primary);
  font-weight: 500;
}

.form-hint {
  width: 100%;
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--app-muted);
}

.list-card {
  padding: 18px 18px 4px;
}

.load-error {
  margin-bottom: 14px;
}

@media (max-width: 767px) {
  .list-card {
    padding: 14px 12px 4px;
  }
}
</style>
