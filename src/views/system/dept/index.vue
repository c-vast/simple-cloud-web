<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import { deptApi, type LongId, type SysDeptDTO, type SysDeptVO } from '@/api'
import { useUserStore } from '@/stores/user'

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
    loadError.value = error instanceof Error ? error.message : '加载部门树失败'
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
const dialogTitle = ref('新增部门')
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

const rules: FormRules = {
  deptName: [{ required: true, message: '请输入部门名称', trigger: 'blur' }],
  phone: [{ pattern: /^[0-9+\- ]{6,20}$/, message: '请输入正确的联系电话', trigger: 'blur' }],
}

function collectDescendantIds(node: SysDeptDTO, result: Set<LongId>) {
  result.add(node.id)
  node.children?.forEach((child) => collectDescendantIds(child, result))
}

const parentOptions = computed(() => {
  const root = { id: 0 as LongId, deptName: '顶级部门', disabled: false }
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
  dialogTitle.value = parentId ? '新增子部门' : '新增顶级部门'
  resetForm()
  form.parentId = parentId
  dialogVisible.value = true
}

function openEdit(row: SysDeptDTO) {
  editingId.value = row.id
  excludedIds.value = new Set()
  collectDescendantIds(row, excludedIds.value)
  dialogTitle.value = `编辑部门 · ${row.deptName}`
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
    ElMessage.success(editingId.value === null ? '新增部门成功' : '更新部门成功')
    dialogVisible.value = false
    await loadTree()
  } catch {
    // 请求拦截器已统一提示错误
  }
}

async function handleDelete(row: SysDeptDTO) {
  try {
    await ElMessageBox.confirm(
      `确定要删除部门「${row.deptName}」吗？存在子部门时后端将拒绝删除。`,
      '删除部门',
      { type: 'warning', confirmButtonText: '确定删除', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  try {
    await deptApi.remove(row.id)
    ElMessage.success('删除成功')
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
        <h1 class="page-title">部门管理</h1>
        <p class="page-desc">维护组织架构树，支持新增下级部门、负责人与联系电话配置，并作为角色数据权限部门来源</p>
      </div>
      <el-button v-permission="'system:dept:save'" type="primary" :icon="'Plus'" @click="openCreate()">
        新增部门
      </el-button>
    </div>

    <div class="page-card list-card">
      <div class="toolbar">
        <el-input
          v-model="query.keyword"
          placeholder="搜索部门名称 / 负责人 / 电话"
          clearable
          style="width: 250px"
          @keyup.enter="handleSearch"
        >
          <template #prefix><el-icon><Search /></el-icon></template>
        </el-input>
        <el-select v-model="query.status" placeholder="全部状态" clearable style="width: 120px" @change="handleSearch">
          <el-option label="正常" :value="1" />
          <el-option label="停用" :value="0" />
        </el-select>
        <el-button type="primary" :icon="'Search'" @click="handleSearch">查询</el-button>
        <el-button :icon="'Refresh'" @click="handleReset">重置</el-button>
        <el-button :icon="'Sort'" @click="toggleExpand">{{ expandAll ? '折叠全部' : '展开全部' }}</el-button>
      </div>

      <el-alert v-if="loadError" :title="loadError" type="error" show-icon class="load-error">
        <template #default>
          <span>{{ loadError }}</span>
          <el-button link type="danger" @click="loadTree">点击重试</el-button>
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
          empty-text="暂无部门数据"
        >
          <el-table-column prop="deptName" label="部门名称" min-width="220" />
          <el-table-column prop="id" label="ID" width="90" align="center" />
          <el-table-column prop="sortNo" label="排序" width="80" align="center" />
          <el-table-column prop="leader" label="负责人" min-width="120">
            <template #default="{ row }">{{ row.leader || '—' }}</template>
          </el-table-column>
          <el-table-column prop="phone" label="联系电话" min-width="150">
            <template #default="{ row }">{{ row.phone || '—' }}</template>
          </el-table-column>
          <el-table-column label="状态" width="96" align="center">
            <template #default="{ row }">
              <span class="status-dot" :class="row.status === 1 ? 'status-enabled' : 'status-disabled'">
                {{ row.status === 1 ? '正常' : '停用' }}
              </span>
            </template>
          </el-table-column>
          <el-table-column
            v-if="canCreate || canUpdate || canRemove"
            label="操作"
            width="230"
            fixed="right"
            align="center"
          >
            <template #default="{ row }">
              <el-button v-if="canCreate" link type="primary" :icon="'Plus'" @click="openCreate(row.id)">
                新增下级
              </el-button>
              <el-button v-if="canUpdate" link type="primary" :icon="'Edit'" @click="openEdit(row)">编辑</el-button>
              <el-button v-if="canRemove" link type="danger" :icon="'Delete'" @click="handleDelete(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </div>

    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="520px" destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="95px">
        <el-form-item label="上级部门" prop="parentId">
          <el-select v-model="form.parentId" placeholder="请选择上级部门" style="width: 100%">
            <el-option
              v-for="opt in parentOptions"
              :key="opt.id"
              :label="opt.deptName"
              :value="opt.id"
              :disabled="opt.disabled"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="部门名称" prop="deptName">
          <el-input v-model="form.deptName" placeholder="请输入部门名称" />
        </el-form-item>
        <el-form-item label="排序">
          <el-input-number v-model="form.sortNo" :min="0" :max="999" />
        </el-form-item>
        <el-form-item label="负责人" prop="leader">
          <el-input v-model="form.leader" placeholder="选填" />
        </el-form-item>
        <el-form-item label="联系电话" prop="phone">
          <el-input v-model="form.phone" placeholder="选填，如 010-88886666" />
        </el-form-item>
        <el-form-item label="状态">
          <el-radio-group v-model="form.status">
            <el-radio :value="1">正常</el-radio>
            <el-radio :value="0">停用</el-radio>
          </el-radio-group>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmit">确定</el-button>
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
