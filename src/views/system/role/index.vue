<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage, ElMessageBox, ElTree, type FormInstance, type FormRules } from 'element-plus'
import {
  deptApi,
  permissionApi,
  roleApi,
  userApi,
  type LongId,
  type SysDeptDTO,
  type SysMenuDTO,
  type SysRoleDTO,
  type SysRoleVO,
  type UserDetailDTO,
} from '@/api'
import Pagination from '@/components/Pagination.vue'
import { useUserStore } from '@/stores/user'
import { formatDateTime } from '@/utils/format'
import { collectDeptIds, uniqueIds, verifyExistingDeptIds } from '@/utils/dept'

const { t } = useI18n()
const userStore = useUserStore()
const loading = ref(false)
const loadError = ref('')
const allRoles = ref<SysRoleDTO[]>([])
const menuTree = ref<SysMenuDTO[]>([])
const deptTree = ref<SysDeptDTO[]>([])

const query = reactive({ keyword: '', status: '', page: 1, size: 10 })

const canCreate = computed(() => userStore.hasPermission('system:role:save'))
const canUpdate = computed(() => userStore.hasPermission('system:role:update'))
const canRemove = computed(() => userStore.hasPermission('system:role:remove'))
const canReadMenu = computed(() => userStore.hasPermission('system:menu:list'))
const canReadDept = computed(() => userStore.hasPermission(['system:dept:list', 'system:user:list']))
const canAssignUsers = computed(() => userStore.hasPermission(['system:role:assignUsers', 'system:role:update']))
const canAssignMenus = computed(() => canReadMenu.value && userStore.hasPermission(['system:role:assignMenus', 'system:role:update']))
const canAssignDepts = computed(() => canReadDept.value && userStore.hasPermission(['system:role:assignDepts', 'system:role:update']))

const filteredRoles = computed(() => {
  const keyword = query.keyword.trim().toLowerCase()
  return allRoles.value.filter((item) => {
    if (query.status !== '' && String(item.status) !== query.status) return false
    if (!keyword) return true
    return [item.roleName, item.roleCode, item.remark ?? ''].some((field) => field.toLowerCase().includes(keyword))
  })
})

const list = computed(() => {
  const start = (query.page - 1) * query.size
  return filteredRoles.value.slice(start, start + query.size)
})
const total = computed(() => filteredRoles.value.length)

async function loadDepts() {
  if (!canReadDept.value) return
  try {
    deptTree.value = (await deptApi.listTree()) ?? []
  } catch {
    // 保留已有部门树，避免校验时因网络抖动清空选项
  }
}

async function loadAll() {
  loading.value = true
  loadError.value = ''
  try {
    const tasks: Promise<void>[] = [
      roleApi.listAll().then((res) => { allRoles.value = res ?? [] }),
    ]
    // 菜单树与部门树属于跨模块读取，按后端 @RequirePermission 分别判断，避免无权限时拖垮角色列表
    if (canReadMenu.value) {
      tasks.push(permissionApi.listTree().then((res) => { menuTree.value = res ?? [] }).catch(() => { menuTree.value = [] }))
    } else {
      menuTree.value = []
    }
    if (canReadDept.value) {
      tasks.push(deptApi.listTree().then((res) => { deptTree.value = res ?? [] }).catch(() => { deptTree.value = [] }))
    } else {
      deptTree.value = []
    }
    await Promise.all(tasks)
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : t('role.loadFailed')
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  query.page = 1
}

function handleReset() {
  query.keyword = ''
  query.status = ''
  query.page = 1
}

// ---- 角色新增 / 编辑 ----
const dialogVisible = ref(false)
const editingId = ref<LongId | null>(null)
const editingName = ref('')
const dialogTitle = computed(() =>
  editingId.value === null ? t('role.createTitle') : t('role.editTitle', { name: editingName.value }),
)
const formRef = ref<FormInstance>()
const formDeptTreeRef = ref<InstanceType<typeof ElTree>>()
const formDefaultDeptKeys = ref<LongId[]>([])
const deptBindLoadError = ref(false)
const submitting = ref(false)
const form = reactive({
  roleName: '',
  roleCode: '',
  sortNo: 0,
  status: 1,
  remark: '',
})

const rules = computed<FormRules>(() => ({
  roleName: [{ required: true, message: t('role.roleNameRequired'), trigger: 'blur' }],
  roleCode: [
    { required: true, message: t('role.roleCodeRequired'), trigger: 'blur' },
    { pattern: /^[a-zA-Z0-9_]+$/, message: t('role.roleCodeFormat'), trigger: 'blur' },
  ],
}))

function openCreate() {
  editingId.value = null
  editingName.value = ''
  formDefaultDeptKeys.value = []
  deptBindLoadError.value = false
  Object.assign(form, { roleName: '', roleCode: '', sortNo: 0, status: 1, remark: '' })
  formRef.value?.clearValidate()
  dialogVisible.value = true
  void loadDepts()
}

async function openEdit(row: SysRoleDTO) {
  editingId.value = row.id
  editingName.value = row.roleName
  formDefaultDeptKeys.value = []
  deptBindLoadError.value = false
  Object.assign(form, {
    roleName: row.roleName,
    roleCode: row.roleCode,
    sortNo: row.sortNo ?? 0,
    status: row.status ?? 1,
    remark: row.remark ?? '',
  })
  formRef.value?.clearValidate()
  // 编辑前先读取已绑定部门，防止 assignDepts 全量覆盖时误清空原有部门关联
  if (canAssignDepts.value) {
    assignLoading.value = true
    try {
      formDefaultDeptKeys.value = (await roleApi.listDeptIdsByRoleId(row.id)) ?? []
    } catch {
      deptBindLoadError.value = true
      ElMessage.warning(t('role.deptLoadWarning'))
    } finally {
      assignLoading.value = false
    }
  }
  dialogVisible.value = true
  void loadDepts()
}

/** 读取角色表单中勾选的部门 ID（含半选父节点，与后端 t_sys_role_dept 写入口径一致） */
function readFormDeptIds(): LongId[] {
  if (!formDeptTreeRef.value) return []
  const checked = formDeptTreeRef.value.getCheckedKeys(false)
  const halfChecked = formDeptTreeRef.value.getHalfCheckedKeys()
  return uniqueIds([...checked, ...halfChecked])
}

/** 校验并写入角色-部门关联（assignDepts 为全量替换语义） */
async function bindRoleDepts(roleId: LongId, force: boolean) {
  if (!canAssignDepts.value) return
  const selected = readFormDeptIds()
  if (!selected.length && !force) return
  const existing = await verifyExistingDeptIds(selected)
  const valid = selected.filter((id) => existing.has(String(id)))
  if (valid.length !== selected.length) {
    ElMessage.warning(t('role.deptRemovedWarning'))
  }
  await roleApi.assignDepts(roleId, valid)
}

async function handleSubmit() {
  if (!formRef.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  const roleCode = form.roleCode.trim()
  if (allRoles.value.some((item) => item.roleCode === roleCode && String(item.id) !== String(editingId.value ?? ''))) {
    ElMessage.error(t('role.roleCodeExists'))
    return
  }
  const payload: SysRoleVO = {
    roleName: form.roleName.trim(),
    roleCode,
    sortNo: form.sortNo,
    status: form.status,
    remark: form.remark,
    ...(editingId.value !== null ? { id: editingId.value } : {}),
  }
  const currentId = editingId.value
  const isCreate = currentId === null
  submitting.value = true
  let savedRoleId: LongId | null = null
  let saved = false
  try {
    if (isCreate) {
      await roleApi.save(payload)
      // save 接口返回 Result<Void>，角色的唯一 roleCode 可用于取回新生成的角色 ID
      const roles = (await roleApi.listAll()) ?? []
      const created = roles.find((item) => item.roleCode === roleCode)
      if (!created) throw new Error(t('role.createIdMissing'))
      savedRoleId = created.id
      saved = true
      await bindRoleDepts(created.id, false)
    } else {
      savedRoleId = currentId
      await roleApi.update(payload)
      saved = true
      if (!deptBindLoadError.value) await bindRoleDepts(currentId, true)
    }
    ElMessage.success(isCreate ? t('role.createSuccess') : t('role.updateSuccess'))
    dialogVisible.value = false
    await loadAll()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('common.saveFailed'))
    if (saved && savedRoleId !== null) {
      // 角色信息已落库但部门绑定失败时，刷新列表并引导用户在「数据部门」中重试
      dialogVisible.value = false
      await loadAll()
      const role = allRoles.value.find((item) => String(item.id) === String(savedRoleId))
      if (role) await openAssignDepts(role)
    }
  } finally {
    submitting.value = false
  }
}

async function handleDelete(row: SysRoleDTO) {
  try {
    await ElMessageBox.confirm(t('role.deleteConfirm', { name: row.roleName }), t('role.deleteTitle'), {
      type: 'warning',
      confirmButtonText: t('common.deleteConfirm'),
      cancelButtonText: t('common.cancel'),
    })
  } catch {
    return
  }
  try {
    await roleApi.remove(row.id)
    ElMessage.success(t('common.deleteSuccess'))
    if (list.value.length === 1 && query.page > 1) query.page--
    await loadAll()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('common.deleteFailed'))
  }
}

// ---- 分配菜单/按钮权限 ----
const assignVisible = ref(false)
const assignRole = ref<SysRoleDTO | null>(null)
const assignLoading = ref(false)
const treeRef = ref<InstanceType<typeof ElTree>>()
const defaultCheckedKeys = ref<LongId[]>([])
const codeMap = ref<Record<LongId, string>>({})

function collectCodes(nodes: SysMenuDTO[]) {
  nodes.forEach((node) => {
    if (node.permission) codeMap.value[node.id] = node.permission
    if (node.children) collectCodes(node.children)
  })
}

async function openAssign(row: SysRoleDTO) {
  assignRole.value = row
  codeMap.value = {}
  if (!menuTree.value.length) {
    try {
      menuTree.value = (await permissionApi.listTree()) ?? []
    } catch {
      menuTree.value = []
    }
  }
  collectCodes(menuTree.value)
  assignLoading.value = true
  try {
    defaultCheckedKeys.value = await roleApi.listMenuIdsByRoleId(row.id)
  } catch (error) {
    defaultCheckedKeys.value = []
    ElMessage.error(error instanceof Error ? error.message : t('role.assignPermissionFailed'))
  } finally {
    assignLoading.value = false
  }
  assignVisible.value = true
}

function collectMenuIds(nodes: SysMenuDTO[]): LongId[] {
  return nodes.flatMap((node) => [node.id, ...(node.children ? collectMenuIds(node.children) : [])])
}

function setTreeCheck(all: boolean) {
  treeRef.value?.setCheckedKeys(all ? collectMenuIds(menuTree.value) : [])
}

async function handleAssignSubmit() {
  if (!assignRole.value || !treeRef.value) return
  const checked = treeRef.value.getCheckedKeys(false)
  const halfChecked = treeRef.value.getHalfCheckedKeys()
  const menuIds = Array.from(new Set<LongId>([...checked, ...halfChecked]))
  assignLoading.value = true
  try {
    await roleApi.assignMenus(assignRole.value.id, menuIds)
    ElMessage.success(t('role.assignPermissionSuccess', { name: assignRole.value.roleName, count: menuIds.length }))
    assignVisible.value = false
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('role.assignFailed'))
  } finally {
    assignLoading.value = false
  }
}

// ---- 分配用户 ----
const assignUsersVisible = ref(false)
const userOptions = ref<UserDetailDTO[]>([])
const selectedUserIds = ref<LongId[]>([])
const assignUsersLoading = ref(false)

async function openAssignUsers(row: SysRoleDTO) {
  assignRole.value = row
  assignUsersVisible.value = true
  assignUsersLoading.value = true
  try {
    const [users, assigned] = await Promise.all([
      userStore.hasPermission('system:user:list') ? userApi.list({ page: 1, size: 200 }) : Promise.resolve(null),
      roleApi.listUsersByRoleId(row.id),
    ])
    userOptions.value = users?.records ?? []
    selectedUserIds.value = (assigned ?? []).map((u) => u.id)
    if (!users) ElMessage.warning(t('role.assignUsersNoUserList'))
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('role.assignUsersFailed'))
  } finally {
    assignUsersLoading.value = false
  }
}

async function handleAssignUsersSubmit() {
  if (!assignRole.value) return
  assignUsersLoading.value = true
  try {
    await roleApi.assignUsers(assignRole.value.id, selectedUserIds.value)
    ElMessage.success(t('role.assignUsersSuccess'))
    assignUsersVisible.value = false
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('role.assignUsersSubmitFailed'))
  } finally {
    assignUsersLoading.value = false
  }
}

// ---- 分配数据权限部门 ----
const assignDeptsVisible = ref(false)
const deptTreeRef = ref<InstanceType<typeof ElTree>>()
const defaultCheckedDeptKeys = ref<LongId[]>([])
const assignDeptsLoading = ref(false)

async function openAssignDepts(row: SysRoleDTO) {
  assignRole.value = row
  assignDeptsLoading.value = true
  try {
    const [assigned] = await Promise.all([roleApi.listDeptIdsByRoleId(row.id), loadDepts()])
    defaultCheckedDeptKeys.value = assigned ?? []
  } catch {
    defaultCheckedDeptKeys.value = []
  } finally {
    assignDeptsLoading.value = false
  }
  assignDeptsVisible.value = true
}

function setDeptCheck(all: boolean) {
  deptTreeRef.value?.setCheckedKeys(all ? collectDeptIds(deptTree.value) : [])
}

async function handleAssignDeptsSubmit() {
  if (!assignRole.value || !deptTreeRef.value) return
  const checked = deptTreeRef.value.getCheckedKeys(false)
  const halfChecked = deptTreeRef.value.getHalfCheckedKeys()
  const selected = uniqueIds([...checked, ...halfChecked])
  assignDeptsLoading.value = true
  try {
    const existing = await verifyExistingDeptIds(selected)
    const deptIds = selected.filter((id) => existing.has(String(id)))
    if (deptIds.length !== selected.length) {
      ElMessage.warning(t('role.assignDeptsRemovedWarning'))
    }
    await roleApi.assignDepts(assignRole.value.id, deptIds)
    ElMessage.success(t('role.assignDeptsSuccess', { name: assignRole.value.roleName, count: deptIds.length }))
    assignDeptsVisible.value = false
  } catch {
    // 请求拦截器已统一提示错误
  } finally {
    assignDeptsLoading.value = false
  }
}

const typeLabel: Record<number, string> = { 1: 'common.directory', 2: 'common.menu', 3: 'common.button' }

onMounted(loadAll)
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">{{ t('role.title') }}</h1>
        <p class="page-desc">{{ t('role.desc') }}</p>
      </div>
      <el-button v-permission="'system:role:save'" type="primary" :icon="'Plus'" @click="openCreate">
        {{ t('role.create') }}
      </el-button>
    </div>

    <div class="page-card list-card">
      <div class="toolbar">
        <el-input v-model="query.keyword" :placeholder="t('role.searchPlaceholder')" clearable style="width: 240px" @keyup.enter="handleSearch">
          <template #prefix><el-icon><Search /></el-icon></template>
        </el-input>
        <el-select v-model="query.status" :placeholder="t('common.allStatus')" clearable style="width: 120px">
          <el-option :label="t('common.enabled')" :value="1" />
          <el-option :label="t('common.disabled')" :value="0" />
        </el-select>
        <el-button type="primary" :icon="'Search'" @click="handleSearch">{{ t('common.search') }}</el-button>
        <el-button :icon="'Refresh'" @click="handleReset">{{ t('common.reset') }}</el-button>
      </div>

      <el-alert v-if="loadError" :title="loadError" type="error" show-icon class="load-error">
        <template #default>
          <span>{{ loadError }}</span>
          <el-button link type="danger" @click="loadAll">{{ t('common.retry') }}</el-button>
        </template>
      </el-alert>

      <div class="table-wrap">
        <el-table v-loading="loading" :data="list" stripe row-key="id" :empty-text="t('common.noData')">
          <el-table-column type="expand" width="48">
            <template #default="{ row }">
              <div class="role-extra">
                <span>{{ t('role.extraCode') }}<code>{{ row.roleCode }}</code></span>
                <span>{{ t('role.extraSort') }}{{ row.sortNo }}</span>
                <span>{{ t('role.extraRemark') }}{{ row.remark || t('common.none') }}</span>
                <span v-if="row.createTime">{{ t('role.extraCreateTime') }}{{ formatDateTime(row.createTime) }}</span>
              </div>
            </template>
          </el-table-column>
          <el-table-column prop="id" :label="t('common.id')" width="80" align="center" />
          <el-table-column prop="roleName" :label="t('role.roleName')" min-width="140" />
          <el-table-column prop="roleCode" :label="t('role.roleCode')" min-width="140">
            <template #default="{ row }"><code>{{ row.roleCode }}</code></template>
          </el-table-column>
          <el-table-column prop="remark" :label="t('common.remark')" min-width="200" show-overflow-tooltip />
          <el-table-column prop="sortNo" :label="t('common.sort')" width="80" align="center" />
          <el-table-column :label="t('common.status')" width="96" align="center">
            <template #default="{ row }">
              <span class="status-dot" :class="row.status === 1 ? 'status-enabled' : 'status-disabled'">
                {{ row.status === 1 ? t('common.enabled') : t('common.disabled') }}
              </span>
            </template>
          </el-table-column>
          <el-table-column v-if="canAssignUsers || canAssignMenus || canAssignDepts || canUpdate || canRemove" :label="t('common.action')" width="360" fixed="right" align="center">
            <template #default="{ row }">
              <el-button v-if="canAssignMenus" link type="primary" :icon="'Key'" @click="openAssign(row)">{{ t('role.assignPermission') }}</el-button>
              <el-button v-if="canAssignDepts" link type="primary" :icon="'OfficeBuilding'" @click="openAssignDepts(row)">{{ t('role.assignDepts') }}</el-button>
              <el-button v-if="canAssignUsers" link type="primary" :icon="'User'" @click="openAssignUsers(row)">{{ t('role.assignUsers') }}</el-button>
              <el-button v-if="canUpdate" link type="primary" :icon="'Edit'" @click="openEdit(row)">{{ t('common.edit') }}</el-button>
              <el-button v-if="canRemove" link type="danger" :icon="'Delete'" @click="handleDelete(row)">{{ t('common.delete') }}</el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>

      <Pagination
        v-model:page="query.page"
        v-model:size="query.size"
        :total="total"
        @update:page="() => {}"
        @update:size="() => {}"
      />
    </div>

    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="560px" destroy-on-close>
      <el-alert
        v-if="deptBindLoadError"
        type="warning"
        :closable="false"
        show-icon
        :title="t('role.deptLoadWarning')"
        class="load-error"
      />
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
        <el-form-item :label="t('role.roleName')" prop="roleName">
          <el-input v-model="form.roleName" :placeholder="t('role.roleNameRequired')" />
        </el-form-item>
        <el-form-item :label="t('role.roleCode')" prop="roleCode">
          <el-input v-model="form.roleCode" :placeholder="t('role.roleCodePlaceholder')" />
        </el-form-item>
        <el-form-item v-if="canAssignDepts" :label="t('role.bindDepts')">
          <el-tree
            ref="formDeptTreeRef"
            v-loading="assignLoading"
            :data="deptTree"
            :props="{ children: 'children', label: 'deptName' }"
            :default-checked-keys="formDefaultDeptKeys"
            :default-expand-all="true"
            node-key="id"
            show-checkbox
            class="permission-tree"
          />
          <div class="form-hint">
            {{ t('role.bindDeptsHint') }}
          </div>
        </el-form-item>
        <el-form-item :label="t('common.sort')">
          <el-input-number v-model="form.sortNo" :min="0" :max="999" />
        </el-form-item>
        <el-form-item :label="t('common.status')">
          <el-radio-group v-model="form.status">
            <el-radio :value="1">{{ t('common.enabled') }}</el-radio>
            <el-radio :value="0">{{ t('common.disabled') }}</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item :label="t('common.remark')">
          <el-input v-model="form.remark" type="textarea" :rows="2" :placeholder="t('common.optional')" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">{{ t('common.cancel') }}</el-button>
        <el-button type="primary" :loading="submitting" :disabled="assignLoading" @click="handleSubmit">{{ t('common.confirm') }}</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="assignVisible" :title="t('role.assignPermissionTitle', { name: assignRole?.roleName ?? '' })" width="580px" destroy-on-close>
      <div class="assign-toolbar">
        <span>{{ t('role.assignPermissionHint') }}</span>
        <div>
          <el-button link type="primary" @click="setTreeCheck(true)">{{ t('common.selectAll') }}</el-button>
          <el-button link type="primary" @click="setTreeCheck(false)">{{ t('common.clear') }}</el-button>
        </div>
      </div>
      <el-tree
        ref="treeRef"
        v-loading="assignLoading"
        :data="menuTree"
        :props="{ children: 'children', label: 'name' }"
        :default-checked-keys="defaultCheckedKeys"
        :default-expand-all="true"
        node-key="id"
        show-checkbox
        class="permission-tree"
      >
        <template #default="{ data }">
          <span class="tree-node">
            <span>{{ data.name }}</span>
            <el-tag size="small" :type="data.type === 3 ? 'warning' : 'info'" effect="plain">
              {{ t(typeLabel[data.type] ?? String(data.type)) }}
            </el-tag>
            <code v-if="data.permission" class="tree-code">{{ data.permission }}</code>
          </span>
        </template>
      </el-tree>
      <template #footer>
        <el-button @click="assignVisible = false">{{ t('common.cancel') }}</el-button>
        <el-button type="primary" :loading="assignLoading" @click="handleAssignSubmit">{{ t('common.saveAssignment') }}</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="assignUsersVisible" :title="t('role.assignUsersTitle', { name: assignRole?.roleName ?? '' })" width="520px" destroy-on-close>
      <el-select v-model="selectedUserIds" multiple filterable :placeholder="t('role.assignUsersPlaceholder')" style="width: 100%">
        <el-option v-for="item in userOptions" :key="item.id" :label="`${item.nickname} (${item.username})`" :value="item.id" />
      </el-select>
      <template #footer>
        <el-button @click="assignUsersVisible = false">{{ t('common.cancel') }}</el-button>
        <el-button type="primary" :loading="assignUsersLoading" @click="handleAssignUsersSubmit">{{ t('common.saveAssignment') }}</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="assignDeptsVisible" :title="t('role.assignDeptsTitle', { name: assignRole?.roleName ?? '' })" width="520px" destroy-on-close>
      <div class="assign-toolbar">
        <span>{{ t('role.assignDeptsHint') }}</span>
        <div>
          <el-button link type="primary" @click="setDeptCheck(true)">{{ t('common.selectAll') }}</el-button>
          <el-button link type="primary" @click="setDeptCheck(false)">{{ t('common.clear') }}</el-button>
        </div>
      </div>
      <el-tree
        ref="deptTreeRef"
        v-loading="assignDeptsLoading"
        :data="deptTree"
        :props="{ children: 'children', label: 'deptName' }"
        :default-checked-keys="defaultCheckedDeptKeys"
        :default-expand-all="true"
        node-key="id"
        show-checkbox
        class="permission-tree"
      />
      <template #footer>
        <el-button @click="assignDeptsVisible = false">{{ t('common.cancel') }}</el-button>
        <el-button type="primary" :loading="assignDeptsLoading" @click="handleAssignDeptsSubmit">{{ t('common.saveAssignment') }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.list-card {
  padding: 18px 18px 4px;
}

.load-error {
  margin-bottom: 14px;
}

.role-extra {
  display: flex;
  gap: 20px;
  flex-wrap: wrap;
  padding: 10px 16px;
  background: #f8fafc;
  border-radius: 6px;
  font-size: 12px;
  color: var(--app-muted);
}

code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  color: #475569;
  background: #f1f5f9;
  padding: 2px 6px;
  border-radius: 4px;
}

.form-hint {
  width: 100%;
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--app-muted);
}

.assign-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 12px;
  font-size: 12px;
  color: var(--app-muted);
}

.permission-tree {
  border: 1px solid var(--app-border);
  border-radius: 8px;
  padding: 8px;
  max-height: 400px;
  overflow-y: auto;
}

.tree-node {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding-right: 8px;
}

.tree-code {
  font-size: 11px;
  color: #94a3b8;
  background: transparent;
  padding: 0;
}

@media (max-width: 767px) {
  .list-card {
    padding: 14px 12px 4px;
  }
}
</style>
