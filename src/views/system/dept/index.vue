<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import { deptApi, type LongId, type SysDeptDTO, type SysDeptVO } from '@/api'
import { useUserStore } from '@/stores/user'

const { t } = useI18n()
const userStore = useUserStore()
const loading = ref(false)
const loadError = ref('')
const deptTree = ref<SysDeptDTO[]>([])
const expandAll = ref(true)
const tableKey = ref(0)

const query = reactive({ keyword: '', status: '' as '' | 0 | 1 })

const canCreate = computed(() => userStore.hasPermission('system:dept:save'))
const canUpdate = computed(() => userStore.hasPermission('system:dept:update'))
const canRemove = computed(() => userStore.hasPermission('system:dept:remove'))

function flatten(nodes: SysDeptDTO[]): SysDeptDTO[] {
  return nodes.flatMap((node) => [node, ...(node.children ? flatten(node.children) : [])])
}

function filterTree(nodes: SysDeptDTO[], word: string, status: '' | 0 | 1): SysDeptDTO[] {
  return nodes.reduce<SysDeptDTO[]>((acc, item) => {
    const children = item.children ? filterTree(item.children, word, status) : []
    const statusMatch = status === '' || item.status === status
    const keywordMatch = !word || [item.deptName, item.leader ?? '', item.phone ?? '']
      .some((field) => field.toLowerCase().includes(word))
    if (statusMatch && (keywordMatch || children.length)) {
      acc.push({ ...item, children: children.length ? children : undefined })
    }
    return acc
  }, [])
}

const displayTree = computed(() => {
  const word = query.keyword.trim().toLowerCase()
  return filterTree(deptTree.value, word, query.status)
})

async function loadTree() {
  loading.value = true
  loadError.value = ''
  try {
    deptTree.value = (await deptApi.listTree()) ?? []
    tableKey.value++
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : t('dept.loadFailed')
  } finally {
    loading.value = false
  }
}

function toggleExpand() {
  expandAll.value = !expandAll.value
  tableKey.value++
}

function handleSearch() {
  tableKey.value++
}

function handleReset() {
  query.keyword = ''
  query.status = ''
  tableKey.value++
}

// ---- 新增 / 编辑部门 ----
const dialogVisible = ref(false)
const dialogMode = ref<'createRoot' | 'createChild' | 'edit'>('createRoot')
const editingName = ref('')
const dialogTitle = computed(() => {
  if (dialogMode.value === 'edit') return t('dept.editTitle', { name: editingName.value })
  return dialogMode.value === 'createChild' ? t('dept.createChild') : t('dept.createRoot')
})
const editingId = ref<LongId | null>(null)
const excludedIds = ref<Set<LongId>>(new Set())
const formRef = ref<FormInstance>()
const form = reactive({
  parentId: 0 as LongId,
  deptName: '',
  sortNo: 0,
  leader: '',
  phone: '',
  status: 1,
})

const rules = computed<FormRules>(() => ({
  deptName: [{ required: true, message: t('dept.deptNameRequired'), trigger: 'blur' }],
  phone: [{ pattern: /^[0-9+\- ]{6,20}$/, message: t('dept.phoneInvalid'), trigger: 'blur' }],
}))

function collectDescendantIds(node: SysDeptDTO, result: Set<LongId>) {
  result.add(node.id)
  node.children?.forEach((child) => collectDescendantIds(child, result))
}

const parentOptions = computed(() => {
  const root = { id: 0 as LongId, deptName: t('dept.root'), disabled: false }
  const options = flatten(deptTree.value)
    .filter((item) => !excludedIds.value.has(item.id))
    .map((item) => ({ id: item.id, deptName: item.deptName, disabled: false }))
  return [root, ...options]
})

function resetForm() {
  Object.assign(form, { parentId: 0, deptName: '', sortNo: 0, leader: '', phone: '', status: 1 })
  formRef.value?.clearValidate()
}

function openCreate(parentId: LongId = 0) {
  editingId.value = null
  excludedIds.value = new Set()
  dialogMode.value = parentId ? 'createChild' : 'createRoot'
  resetForm()
  form.parentId = parentId
  dialogVisible.value = true
}

function openEdit(row: SysDeptDTO) {
  editingId.value = row.id
  excludedIds.value = new Set()
  collectDescendantIds(row, excludedIds.value)
  dialogMode.value = 'edit'
  editingName.value = row.deptName
  Object.assign(form, {
    parentId: row.parentId ?? 0,
    deptName: row.deptName,
    sortNo: row.sortNo ?? 0,
    leader: row.leader ?? '',
    phone: row.phone ?? '',
    status: row.status ?? 1,
  })
  formRef.value?.clearValidate()
  dialogVisible.value = true
}

async function handleSubmit() {
  if (!formRef.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  const payload: SysDeptVO = {
    deptName: form.deptName,
    parentId: form.parentId,
    sortNo: form.sortNo,
    leader: form.leader || undefined,
    phone: form.phone || undefined,
    status: form.status,
    ...(editingId.value !== null ? { id: editingId.value } : {}),
  }
  try {
    if (editingId.value === null) await deptApi.save(payload)
    else await deptApi.update(payload)
    ElMessage.success(editingId.value === null ? t('dept.createSuccess') : t('dept.updateSuccess'))
    dialogVisible.value = false
    await loadTree()
  } catch {
    // 请求拦截器已统一提示错误
  }
}

async function handleDelete(row: SysDeptDTO) {
  try {
    await ElMessageBox.confirm(
      t('dept.deleteConfirm', { name: row.deptName }),
      t('dept.deleteTitle'),
      { type: 'warning', confirmButtonText: t('common.deleteConfirm'), cancelButtonText: t('common.cancel') },
    )
  } catch {
    return
  }
  try {
    await deptApi.remove(row.id)
    ElMessage.success(t('common.deleteSuccess'))
    await loadTree()
  } catch {
    // 请求拦截器已统一提示错误
  }
}

onMounted(loadTree)
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">{{ t('dept.title') }}</h1>
        <p class="page-desc">{{ t('dept.desc') }}</p>
      </div>
      <el-button v-permission="'system:dept:save'" type="primary" :icon="'Plus'" @click="openCreate()">
        {{ t('dept.create') }}
      </el-button>
    </div>

    <div class="page-card list-card">
      <div class="toolbar">
        <el-input
          v-model="query.keyword"
          :placeholder="t('dept.searchPlaceholder')"
          clearable
          style="width: 250px"
          @keyup.enter="handleSearch"
        >
          <template #prefix><el-icon><Search /></el-icon></template>
        </el-input>
        <el-select v-model="query.status" :placeholder="t('common.allStatus')" clearable style="width: 120px" @change="handleSearch">
          <el-option :label="t('common.enabled')" :value="1" />
          <el-option :label="t('common.disabled')" :value="0" />
        </el-select>
        <el-button type="primary" :icon="'Search'" @click="handleSearch">{{ t('common.search') }}</el-button>
        <el-button :icon="'Refresh'" @click="handleReset">{{ t('common.reset') }}</el-button>
        <el-button :icon="'Sort'" @click="toggleExpand">{{ expandAll ? t('common.collapseAll') : t('common.expandAll') }}</el-button>
      </div>

      <el-alert v-if="loadError" :title="loadError" type="error" show-icon class="load-error">
        <template #default>
          <span>{{ loadError }}</span>
          <el-button link type="danger" @click="loadTree">{{ t('common.retry') }}</el-button>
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
          :empty-text="t('dept.emptyText')"
        >
          <el-table-column prop="deptName" :label="t('dept.deptName')" min-width="220" />
          <el-table-column prop="id" :label="t('common.id')" width="90" align="center" />
          <el-table-column prop="sortNo" :label="t('common.sort')" width="80" align="center" />
          <el-table-column prop="leader" :label="t('dept.leader')" min-width="120">
            <template #default="{ row }">{{ row.leader || t('common.none') }}</template>
          </el-table-column>
          <el-table-column prop="phone" :label="t('dept.phone')" min-width="150">
            <template #default="{ row }">{{ row.phone || t('common.none') }}</template>
          </el-table-column>
          <el-table-column :label="t('common.status')" width="96" align="center">
            <template #default="{ row }">
              <span class="status-dot" :class="row.status === 1 ? 'status-enabled' : 'status-disabled'">
                {{ row.status === 1 ? t('common.enabled') : t('common.disabled') }}
              </span>
            </template>
          </el-table-column>
          <el-table-column
            v-if="canCreate || canUpdate || canRemove"
            :label="t('common.action')"
            width="230"
            fixed="right"
            align="center"
          >
            <template #default="{ row }">
              <el-button v-if="canCreate" link type="primary" :icon="'Plus'" @click="openCreate(row.id)">
                {{ t('dept.createChildTitle') }}
              </el-button>
              <el-button v-if="canUpdate" link type="primary" :icon="'Edit'" @click="openEdit(row)">{{ t('common.edit') }}</el-button>
              <el-button v-if="canRemove" link type="danger" :icon="'Delete'" @click="handleDelete(row)">{{ t('common.delete') }}</el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </div>

    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="520px" destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="95px">
        <el-form-item :label="t('dept.parent')" prop="parentId">
          <el-select v-model="form.parentId" :placeholder="t('dept.parentPlaceholder')" style="width: 100%">
            <el-option
              v-for="opt in parentOptions"
              :key="opt.id"
              :label="opt.deptName"
              :value="opt.id"
              :disabled="opt.disabled"
            />
          </el-select>
        </el-form-item>
        <el-form-item :label="t('dept.deptName')" prop="deptName">
          <el-input v-model="form.deptName" :placeholder="t('dept.deptNameRequired')" />
        </el-form-item>
        <el-form-item :label="t('common.sort')">
          <el-input-number v-model="form.sortNo" :min="0" :max="999" />
        </el-form-item>
        <el-form-item :label="t('dept.leader')" prop="leader">
          <el-input v-model="form.leader" :placeholder="t('common.optional')" />
        </el-form-item>
        <el-form-item :label="t('dept.phone')" prop="phone">
          <el-input v-model="form.phone" :placeholder="t('dept.phonePlaceholder')" />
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

@media (max-width: 767px) {
  .list-card {
    padding: 14px 12px 4px;
  }
}
</style>
