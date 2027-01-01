<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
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
import UserAvatar from '@/components/UserAvatar.vue'
import { useUserStore } from '@/stores/user'
import { formatDateTime } from '@/utils/format'
import { buildDeptNameMap, uniqueIds, verifyExistingDeptIds } from '@/utils/dept'

const { t } = useI18n()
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
    loadError.value = error instanceof Error ? error.message : t('user.loadFailed')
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
const editingId = ref<LongId | null>(null)
const editingUsername = ref('')
const dialogTitle = computed(() =>
  editingId.value === null ? t('user.createTitle') : t('user.editTitle', { name: editingUsername.value }),
)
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

const rules = computed<FormRules>(() => ({
  username: [
    { required: true, message: t('user.usernameRequired'), trigger: 'blur' },
    { min: 3, max: 20, message: t('user.usernameLength'), trigger: 'blur' },
  ],
  password: [{ required: true, message: t('user.passwordRequired'), trigger: 'blur' }],
  nickname: [{ required: true, message: t('user.nicknameRequired'), trigger: 'blur' }],
  email: [
    { required: true, message: t('user.emailRequired'), trigger: 'blur' },
    { type: 'email', message: t('user.emailInvalid'), trigger: 'blur' },
  ],
  mobile: [
    { required: true, message: t('user.mobileRequired'), trigger: 'blur' },
    { pattern: /^1[3-9]\d{9}$/, message: t('user.mobileInvalid'), trigger: 'blur' },
  ],
}))

function openCreate() {
  editingId.value = null
  editingUsername.value = ''
  originalDeptId.value = null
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
  editingUsername.value = row.username
  originalDeptId.value = row.deptId ?? null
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
    throw new Error(t('user.deptNotFound'))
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
      ElMessage.success(t('user.createSuccess'))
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
      ElMessage.success(t('user.updateSuccess'))
    }
    dialogVisible.value = false
    await loadList()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('common.saveFailed'))
  } finally {
    submitting.value = false
  }
}

async function handleToggleEnable(row: UserDetailDTO) {
  const nextEnable = row.enable === 1 ? 0 : 1
  try {
    await userApi.updateEnable(row.id, nextEnable)
    ElMessage.success(nextEnable === 1 ? t('user.enableSuccess') : t('user.disableSuccess'))
    await loadList()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('common.actionFailed'))
  }
}

async function handleDelete(row: UserDetailDTO) {
  try {
    await ElMessageBox.confirm(t('user.deleteConfirm', { name: row.nickname, username: row.username }), t('user.deleteTitle'), {
      type: 'warning',
      confirmButtonText: t('common.deleteConfirm'),
      cancelButtonText: t('common.cancel'),
    })
  } catch {
    return
  }
  try {
    await userApi.remove(row.id)
    ElMessage.success(t('common.deleteSuccess'))
    if (list.value.length === 1 && query.page > 1) query.page--
    await loadList()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('common.deleteFailed'))
  }
}

// ---- 重置密码 ----
const resetVisible = ref(false)
const resetTarget = ref<UserDetailDTO | null>(null)
const resetFormRef = ref<FormInstance>()
const resetForm = reactive({ newPassword: '' })
const resetRules = computed<FormRules>(() => ({
  newPassword: [
    { required: true, message: t('profile.newPasswordRequired'), trigger: 'blur' },
    { min: 6, message: t('user.newPasswordMin'), trigger: 'blur' },
  ],
}))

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
    ElMessage.success(t('user.resetSuccess'))
    resetVisible.value = false
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('user.resetFailed'))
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
      t('user.batchEnableConfirm', {
        action: enable === 1 ? t('common.enable') : t('common.disable'),
        count: selectedIds.value.length,
      }),
      t('user.batchTitle'),
      { type: 'warning', confirmButtonText: t('common.confirm'), cancelButtonText: t('common.cancel') },
    )
  } catch {
    return
  }
  batchLoading.value = true
  try {
    await userApi.batchUpdateEnable(selectedIds.value, enable)
    ElMessage.success(
      enable === 1
        ? t('user.batchEnableSuccess', { count: selectedIds.value.length })
        : t('user.batchDisableSuccess', { count: selectedIds.value.length }),
    )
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
      t('user.batchRemoveConfirm', { count: selectedIds.value.length }),
      t('user.batchRemoveTitle'),
      { type: 'warning', confirmButtonText: t('common.deleteConfirm'), cancelButtonText: t('common.cancel') },
    )
  } catch {
    return
  }
  const removedCount = selectedIds.value.length
  batchLoading.value = true
  try {
    await userApi.batchRemove(selectedIds.value)
    ElMessage.success(t('user.batchRemoveSuccess', { count: removedCount }))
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
    ElMessage.success(message || t('user.importSuccess'))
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
        <h1 class="page-title">{{ t('user.title') }}</h1>
        <p class="page-desc">{{ t('user.desc') }}</p>
      </div>
      <div class="header-actions">
        <el-button v-if="canImport" :icon="'Upload'" :loading="batchLoading" @click="handleImportClick">{{ t('user.import') }}</el-button>
        <el-button v-if="canImport" :icon="'Download'" @click="handleImportTemplate">{{ t('user.importTemplate') }}</el-button>
        <el-button v-if="canExport" :icon="'Download'" @click="handleExport">{{ t('user.export') }}</el-button>
        <el-button v-if="canCreate" type="primary" :icon="'Plus'" @click="openCreate">
          {{ t('user.create') }}
        </el-button>
      </div>
    </div>

    <input ref="fileInput" type="file" accept=".xlsx" class="hidden-input" @change="handleImportFile">

    <div class="page-card list-card">
      <div class="toolbar">
        <el-select v-model="query.field" style="width: 110px">
          <el-option :label="t('user.username')" value="username" />
          <el-option :label="t('user.nickname')" value="nickname" />
          <el-option :label="t('user.mobile')" value="mobile" />
          <el-option :label="t('user.email')" value="email" />
        </el-select>
        <el-input
          v-model="query.keyword"
          :placeholder="t('common.searchKeyword')"
          clearable
          style="width: 220px"
          @keyup.enter="handleSearch"
        >
          <template #prefix><el-icon><Search /></el-icon></template>
        </el-input>
        <el-select v-model="query.enable" :placeholder="t('common.allStatus')" clearable style="width: 120px">
          <el-option :label="t('common.isEnabled')" :value="1" />
          <el-option :label="t('common.isDisabled')" :value="0" />
        </el-select>
        <el-tree-select
          v-model="query.deptId"
          :data="deptTree"
          :props="{ children: 'children', label: 'deptName' }"
          node-key="id"
          default-expand-all
          check-strictly
          clearable
          :placeholder="t('user.allDepts')"
          style="width: 200px"
        />
        <el-button type="primary" :icon="'Search'" @click="handleSearch">{{ t('common.search') }}</el-button>
        <el-button :icon="'Refresh'" @click="handleReset">{{ t('common.reset') }}</el-button>
        <template v-if="selectedIds.length">
          <span class="selected-hint">{{ t('common.selectedCount', { count: selectedIds.length }) }}</span>
          <el-button v-if="canUpdate" :loading="batchLoading" @click="handleBatchEnable(1)">{{ t('user.batchEnable') }}</el-button>
          <el-button v-if="canUpdate" :loading="batchLoading" @click="handleBatchEnable(0)">{{ t('user.batchDisable') }}</el-button>
          <el-button v-if="canRemove" type="danger" :loading="batchLoading" @click="handleBatchRemove">{{ t('user.batchRemove') }}</el-button>
        </template>
      </div>

      <el-alert v-if="loadError" :title="loadError" type="error" show-icon class="load-error">
        <template #default>
          <span>{{ loadError }}</span>
          <el-button link type="danger" @click="loadList">{{ t('common.retry') }}</el-button>
        </template>
      </el-alert>

      <div class="table-wrap">
        <el-table
          v-loading="loading"
          :data="list"
          stripe
          row-key="id"
          :empty-text="t('user.emptyText')"
          @selection-change="handleSelectionChange"
        >
          <el-table-column type="selection" width="46" align="center" :selectable="() => canUpdate || canRemove" />
          <el-table-column prop="id" :label="t('common.id')" width="80" align="center" />
          <el-table-column :label="t('user.avatar')" width="64" align="center">
            <template #default="{ row }">
              <UserAvatar
                :user-id="row.id"
                :avatar-url="row.avatarUrl"
                :avatar-file-id="row.avatarFileId"
                :name="row.nickname || row.username"
                :size="32"
              />
            </template>
          </el-table-column>
          <el-table-column prop="username" :label="t('user.username')" min-width="120" show-overflow-tooltip />
          <el-table-column prop="nickname" :label="t('user.nickname')" min-width="110" show-overflow-tooltip />
          <el-table-column prop="email" :label="t('user.email')" min-width="180" show-overflow-tooltip />
          <el-table-column prop="mobile" :label="t('user.mobile')" min-width="130" />
          <el-table-column :label="t('user.dept')" min-width="130" show-overflow-tooltip>
            <template #default="{ row }">
              {{ row.deptId !== null && row.deptId !== undefined
                ? (deptNameMap.get(String(row.deptId)) ?? t('user.deptFallback', { id: row.deptId }))
                : t('common.none') }}
            </template>
          </el-table-column>
          <el-table-column :label="t('common.status')" width="96" align="center">
            <template #default="{ row }">
              <span class="status-dot" :class="row.enable === 1 ? 'status-enabled' : 'status-disabled'">
                {{ row.enable === 1 ? t('user.statusEnabled') : t('user.statusDisabled') }}
              </span>
            </template>
          </el-table-column>
          <el-table-column :label="t('user.createTime')" min-width="160">
            <template #default="{ row }">{{ formatDateTime(row.createTime) }}</template>
          </el-table-column>
          <el-table-column v-if="canUpdate || canRemove || canResetPassword" :label="t('common.action')" width="250" fixed="right" align="center">
            <template #default="{ row }">
              <el-button v-if="canUpdate" link type="primary" :icon="'Edit'" @click="openEdit(row)">{{ t('common.edit') }}</el-button>
              <el-button v-if="canUpdate" link type="warning" @click="handleToggleEnable(row)">
                {{ row.enable === 1 ? t('common.disable') : t('common.enable') }}
              </el-button>
              <el-button v-if="canResetPassword" link type="primary" :icon="'Key'" @click="openResetPassword(row)">
                {{ t('user.resetPassword') }}
              </el-button>
              <el-button v-if="canRemove" link type="danger" :icon="'Delete'" @click="handleDelete(row)">{{ t('common.delete') }}</el-button>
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
        <el-form-item :label="t('user.username')" prop="username">
          <el-input v-model="form.username" :placeholder="t('user.usernameRequired')" :disabled="editingId !== null" />
        </el-form-item>
        <el-form-item v-if="editingId === null" :label="t('user.password')" prop="password">
          <el-input v-model="form.password" type="password" show-password :placeholder="t('user.initialPassword')" />
        </el-form-item>
        <el-form-item :label="t('user.nickname')" prop="nickname">
          <el-input v-model="form.nickname" :placeholder="t('user.nicknameRequired')" />
        </el-form-item>
        <el-form-item :label="t('user.email')" prop="email">
          <el-input v-model="form.email" :placeholder="t('user.emailPlaceholder')" />
        </el-form-item>
        <el-form-item :label="t('user.mobile')" prop="mobile">
          <el-input v-model="form.mobile" :placeholder="t('user.mobilePlaceholder')" maxlength="11" />
        </el-form-item>
        <el-form-item :label="t('user.dept')" prop="deptId">
          <el-tree-select
            v-model="form.deptId"
            :data="deptTree"
            :props="{ children: 'children', label: 'deptName' }"
            node-key="id"
            default-expand-all
            check-strictly
            :clearable="editingId === null || originalDeptId === null"
            :placeholder="t('user.deptPlaceholder')"
            style="width: 100%"
          />
          <div v-if="editingId === null" class="form-hint">
            {{ t('user.deptFormHint') }}
          </div>
        </el-form-item>
        <el-form-item v-if="editingId === null" :label="t('user.role')" prop="roleIds">
          <el-select v-model="form.roleIds" multiple filterable clearable :placeholder="t('user.rolePlaceholder')" style="width: 100%">
            <el-option v-for="item in roleOptions" :key="item.id" :label="`${item.roleName} (${item.roleCode})`" :value="item.id" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="editingId !== null" :label="t('common.status')">
          <el-radio-group v-model="form.enable">
            <el-radio :value="1">{{ t('user.statusEnabled') }}</el-radio>
            <el-radio :value="0">{{ t('user.statusDisabled') }}</el-radio>
          </el-radio-group>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">{{ t('common.cancel') }}</el-button>
        <el-button type="primary" :loading="submitting" @click="handleSubmit">{{ t('common.confirm') }}</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="resetVisible" :title="t('user.resetPasswordTitle', { name: resetTarget?.username ?? '' })" width="420px" destroy-on-close>
      <el-form ref="resetFormRef" :model="resetForm" :rules="resetRules" label-width="90px">
        <el-form-item :label="t('user.newPassword')" prop="newPassword">
          <el-input v-model="resetForm.newPassword" type="password" show-password :placeholder="t('user.newPasswordPlaceholder')" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="resetVisible = false">{{ t('common.cancel') }}</el-button>
        <el-button type="primary" :loading="submitting" @click="handleResetPassword">{{ t('user.confirmReset') }}</el-button>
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
