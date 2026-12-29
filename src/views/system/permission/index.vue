<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import { permissionApi, type LongId, type SysMenuDTO, type SysMenuVO } from '@/api'
import { useUserStore } from '@/stores/user'

const { t } = useI18n()
const userStore = useUserStore()
const loading = ref(false)
const loadError = ref('')
const keyword = ref('')
const tree = ref<SysMenuDTO[]>([])
const flatList = ref<SysMenuDTO[]>([])
const expandAll = ref(true)
const tableKey = ref(0)

const canCreate = computed(() => userStore.hasPermission('system:permission:list'))
const canUpdate = computed(() => userStore.hasPermission('system:permission:list'))
const canDelete = computed(() => userStore.hasPermission('system:permission:list'))

const typeMeta: Record<number, { label: string; tag: 'info' | 'primary' | 'warning' }> = {
  1: { label: 'common.directory', tag: 'info' },
  2: { label: 'common.menu', tag: 'primary' },
  3: { label: 'common.button', tag: 'warning' },
}

function flatten(nodes: SysMenuDTO[]): SysMenuDTO[] {
  return nodes.flatMap((node) => [node, ...(node.children ? flatten(node.children) : [])])
}

function filterTree(nodes: SysMenuDTO[], word: string): SysMenuDTO[] {
  if (!word) return nodes
  const lower = word.toLowerCase()
  return nodes.reduce<SysMenuDTO[]>((acc, item) => {
    const children = item.children ? filterTree(item.children, word) : []
    const selfMatch = [item.name, item.permission ?? '', item.path ?? '', item.component ?? '']
      .some((field) => field.toLowerCase().includes(lower))
    if (selfMatch || children.length) {
      acc.push({ ...item, children: children.length ? children : undefined })
    }
    return acc
  }, [])
}

const displayTree = computed(() => filterTree(tree.value, keyword.value.trim()))
const parentOptions = computed(() => [
  { id: 0, name: t('permission.rootParent') },
  ...flatList.value
    .filter((item) => item.type !== 3 && item.id !== editingId.value)
    .map((item) => ({ id: item.id, name: `${item.name} (${item.permission || t('permission.noPermissionCode')})` })),
])

async function loadList() {
  loading.value = true
  loadError.value = ''
  try {
    const data = await permissionApi.listTree()
    tree.value = data ?? []
    flatList.value = flatten(tree.value)
    expandAll.value = true
    tableKey.value++
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : t('permission.loadFailed')
  } finally {
    loading.value = false
  }
}

function toggleExpand() {
  expandAll.value = !expandAll.value
  tableKey.value++
}

// ---- 新增 / 编辑 ----
const dialogVisible = ref(false)
const dialogMode = ref<'createRoot' | 'createChild' | 'edit'>('createRoot')
const editingName = ref('')
const dialogTitle = computed(() => {
  if (dialogMode.value === 'edit') return t('permission.editTitle', { name: editingName.value })
  return dialogMode.value === 'createChild' ? t('permission.createChildTitle') : t('permission.createRootTitle')
})
const editingId = ref<LongId | null>(null)
const formRef = ref<FormInstance>()
const form = reactive({
  parentId: 0 as LongId,
  type: 3,
  name: '',
  permission: '',
  path: '',
  component: '',
  icon: '',
  sortNo: 1,
  hidden: 0,
  status: 1,
})

const rules = computed<FormRules>(() => ({
  name: [{ required: true, message: t('permission.nameRequired'), trigger: 'blur' }],
  type: [{ required: true, message: t('permission.typeRequired'), trigger: 'change' }],
  permission: [{ required: true, message: t('permission.permissionCodeRequired'), trigger: 'blur' }],
}))

function resetForm() {
  Object.assign(form, {
    parentId: 0,
    type: 3,
    name: '',
    permission: '',
    path: '',
    component: '',
    icon: '',
    sortNo: 1,
    hidden: 0,
    status: 1,
  })
  formRef.value?.clearValidate()
}

function openCreate(parentId: LongId = 0) {
  editingId.value = null
  dialogMode.value = parentId ? 'createChild' : 'createRoot'
  resetForm()
  form.parentId = parentId
  dialogVisible.value = true
}

function openEdit(row: SysMenuDTO) {
  editingId.value = row.id
  dialogMode.value = 'edit'
  editingName.value = row.name
  Object.assign(form, {
    parentId: row.parentId,
    type: row.type,
    name: row.name,
    permission: row.permission ?? '',
    path: row.path ?? '',
    component: row.component ?? '',
    icon: row.icon ?? '',
    sortNo: row.sortNo ?? 1,
    hidden: row.hidden ?? 0,
    status: row.status ?? 1,
  })
  formRef.value?.clearValidate()
  dialogVisible.value = true
}

async function handleSubmit() {
  if (!formRef.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  const payload: SysMenuVO = {
    parentId: form.parentId,
    type: form.type,
    name: form.name,
    permission: form.permission || undefined,
    path: form.path || undefined,
    component: form.component || undefined,
    icon: form.icon || undefined,
    sortNo: form.sortNo,
    hidden: form.hidden,
    status: form.status,
    ...(editingId.value !== null ? { id: editingId.value } : {}),
  }
  try {
    if (editingId.value === null) await permissionApi.save(payload)
    else await permissionApi.update(payload)
    ElMessage.success(editingId.value === null ? t('permission.createSuccess') : t('permission.updateSuccess'))
    dialogVisible.value = false
    await loadList()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('common.saveFailed'))
  }
}

async function handleDelete(row: SysMenuDTO) {
  try {
    await ElMessageBox.confirm(t('permission.deleteConfirm', { name: row.name }), t('permission.deleteTitle'), {
      type: 'warning',
      confirmButtonText: t('common.deleteConfirm'),
      cancelButtonText: t('common.cancel'),
    })
  } catch {
    return
  }
  try {
    await permissionApi.remove(row.id)
    ElMessage.success(t('common.deleteSuccess'))
    await loadList()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('common.deleteFailed'))
  }
}

onMounted(loadList)
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">{{ t('permission.title') }}</h1>
        <p class="page-desc">{{ t('permission.desc') }}</p>
      </div>
      <el-button v-permission="'system:permission:list'" type="primary" :icon="'Plus'" @click="openCreate()">
        {{ t('permission.create') }}
      </el-button>
    </div>

    <div class="page-card list-card">
      <div class="toolbar">
        <el-input v-model="keyword" :placeholder="t('permission.searchPlaceholder')" clearable style="width: 260px">
          <template #prefix><el-icon><Search /></el-icon></template>
        </el-input>
        <el-button :icon="'Sort'" @click="toggleExpand">{{ expandAll ? t('common.collapseAll') : t('common.expandAll') }}</el-button>
        <el-button :icon="'Refresh'" @click="loadList">{{ t('common.refresh') }}</el-button>
      </div>

      <el-alert v-if="loadError" :title="loadError" type="error" show-icon class="load-error">
        <template #default>
          <span>{{ loadError }}</span>
          <el-button link type="danger" @click="loadList">{{ t('common.retry') }}</el-button>
        </template>
      </el-alert>

      <div class="table-wrap">
        <el-table
          :key="tableKey"
          v-loading="loading"
          :data="displayTree"
          row-key="id"
          :tree-props="{ children: 'children' }"
          :default-expand-all="expandAll"
          stripe
          :empty-text="t('permission.emptyText')"
        >
          <el-table-column prop="name" :label="t('common.name')" min-width="190" />
          <el-table-column :label="t('common.type')" width="90" align="center">
            <template #default="{ row }">
              <el-tag :type="typeMeta[row.type]?.tag ?? 'info'" size="small">
                {{ t(typeMeta[row.type]?.label ?? String(row.type)) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column :label="t('permission.permissionCode')" min-width="190">
            <template #default="{ row }">
              <code v-if="row.permission">{{ row.permission }}</code>
              <span v-else class="text-muted">{{ t('common.none') }}</span>
            </template>
          </el-table-column>
          <el-table-column :label="t('permission.routeComponent')" min-width="180" show-overflow-tooltip>
            <template #default="{ row }">
              <span>{{ row.path || row.component || t('common.none') }}</span>
            </template>
          </el-table-column>
          <el-table-column prop="sortNo" :label="t('common.sort')" width="80" align="center" />
          <el-table-column :label="t('permission.visible')" width="80" align="center">
            <template #default="{ row }">{{ row.hidden === 1 ? t('permission.hidden') : t('permission.visible') }}</template>
          </el-table-column>
          <el-table-column :label="t('common.status')" width="90" align="center">
            <template #default="{ row }">
              <span class="status-dot" :class="row.status === 1 ? 'status-enabled' : 'status-disabled'">
                {{ row.status === 1 ? t('common.enabled') : t('common.disabled') }}
              </span>
            </template>
          </el-table-column>
          <el-table-column v-if="canCreate || canUpdate || canDelete" :label="t('common.action')" width="230" fixed="right" align="center">
            <template #default="{ row }">
              <el-button v-if="canCreate && row.type !== 3" link type="primary" :icon="'Plus'" @click="openCreate(row.id)">
                {{ t('permission.createSub') }}
              </el-button>
              <el-button v-if="canUpdate" link type="primary" :icon="'Edit'" @click="openEdit(row)">{{ t('common.edit') }}</el-button>
              <el-button v-if="canDelete" link type="danger" :icon="'Delete'" @click="handleDelete(row)">{{ t('common.delete') }}</el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </div>

    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="540px" destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="95px">
        <el-form-item :label="t('permission.parent')" prop="parentId">
          <el-select v-model="form.parentId" :placeholder="t('permission.parentPlaceholder')" style="width: 100%">
            <el-option v-for="opt in parentOptions" :key="opt.id" :label="opt.name" :value="opt.id" />
          </el-select>
        </el-form-item>
        <el-form-item :label="t('common.type')" prop="type">
          <el-radio-group v-model="form.type">
            <el-radio :value="1">{{ t('common.directory') }}</el-radio>
            <el-radio :value="2">{{ t('common.menu') }}</el-radio>
            <el-radio :value="3">{{ t('common.button') }}</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item :label="t('common.name')" prop="name">
          <el-input v-model="form.name" :placeholder="t('permission.namePlaceholder')" />
        </el-form-item>
        <el-form-item :label="t('permission.permissionCode')" prop="permission">
          <el-input v-model="form.permission" placeholder="system:user:resetPassword" />
        </el-form-item>
        <el-form-item v-if="form.type !== 3" :label="t('permission.routePath')">
          <el-input v-model="form.path" placeholder="/system/user" />
        </el-form-item>
        <el-form-item v-if="form.type !== 3" :label="t('permission.component')">
          <el-input v-model="form.component" placeholder="system/user/index" />
        </el-form-item>
        <el-form-item v-if="form.type !== 3" :label="t('permission.icon')">
          <el-input v-model="form.icon" placeholder="user" />
        </el-form-item>
        <el-form-item :label="t('common.sort')">
          <el-input-number v-model="form.sortNo" :min="0" :max="999" />
        </el-form-item>
        <el-form-item :label="t('permission.isHidden')">
          <el-radio-group v-model="form.hidden">
            <el-radio :value="0">{{ t('permission.visible') }}</el-radio>
            <el-radio :value="1">{{ t('permission.hidden') }}</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item :label="t('common.status')">
          <el-radio-group v-model="form.status">
            <el-radio :value="1">{{ t('common.enabled') }}</el-radio>
            <el-radio :value="0">{{ t('common.disabled') }}</el-radio>
          </el-radio-group>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">{{ t('common.cancel') }}</el-button>
        <el-button type="primary" @click="handleSubmit">{{ t('common.confirm') }}</el-button>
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

.text-muted {
  color: #9ca3af;
  font-size: 12px;
}

code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  color: #475569;
  background: #f1f5f9;
  padding: 2px 6px;
  border-radius: 4px;
}

@media (max-width: 767px) {
  .list-card {
    padding: 14px 12px 4px;
  }
}
</style>
