<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import { permissionApi, type LongId, type SysMenuDTO, type SysMenuVO } from '@/api'
import { useUserStore } from '@/stores/user'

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
  1: { label: '目录', tag: 'info' },
  2: { label: '菜单', tag: 'primary' },
  3: { label: '按钮', tag: 'warning' },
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
  { id: 0, name: '顶级（无上级）' },
  ...flatList.value
    .filter((item) => item.type !== 3 && item.id !== editingId.value)
    .map((item) => ({ id: item.id, name: `${item.name} (${item.permission || '无权限码'})` })),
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
    loadError.value = error instanceof Error ? error.message : '加载权限树失败'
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
const dialogTitle = ref('新增权限')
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

const rules: FormRules = {
  name: [{ required: true, message: '请输入名称', trigger: 'blur' }],
  type: [{ required: true, message: '请选择类型', trigger: 'change' }],
  permission: [{ required: true, message: '请输入权限标识', trigger: 'blur' }],
}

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
  dialogTitle.value = parentId ? '新增子级菜单/按钮' : '新增顶级菜单'
  resetForm()
  form.parentId = parentId
  dialogVisible.value = true
}

function openEdit(row: SysMenuDTO) {
  editingId.value = row.id
  dialogTitle.value = `编辑 · ${row.name}`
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
    ElMessage.success(editingId.value === null ? '新增成功' : '更新成功')
    dialogVisible.value = false
    await loadList()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '保存失败')
  }
}

async function handleDelete(row: SysMenuDTO) {
  try {
    await ElMessageBox.confirm(`确定要删除「${row.name}」吗？若存在子菜单后端将拒绝删除。`, '删除菜单/按钮', {
      type: 'warning',
      confirmButtonText: '确定删除',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  try {
    await permissionApi.remove(row.id)
    ElMessage.success('删除成功')
    await loadList()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '删除失败')
  }
}

onMounted(loadList)
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">权限管理</h1>
        <p class="page-desc">维护目录、菜单与按钮权限，权限标识与后端 @RequirePermission 及 t_sys_menu 对应</p>
      </div>
      <el-button v-permission="'system:permission:list'" type="primary" :icon="'Plus'" @click="openCreate()">
        新增权限
      </el-button>
    </div>

    <div class="page-card list-card">
      <div class="toolbar">
        <el-input v-model="keyword" placeholder="搜索名称 / 权限标识 / 路径" clearable style="width: 260px">
          <template #prefix><el-icon><Search /></el-icon></template>
        </el-input>
        <el-button :icon="'Sort'" @click="toggleExpand">{{ expandAll ? '折叠全部' : '展开全部' }}</el-button>
        <el-button :icon="'Refresh'" @click="loadList">刷新</el-button>
      </div>

      <el-alert v-if="loadError" :title="loadError" type="error" show-icon class="load-error">
        <template #default>
          <span>{{ loadError }}</span>
          <el-button link type="danger" @click="loadList">点击重试</el-button>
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
          empty-text="暂无权限数据"
        >
          <el-table-column prop="name" label="名称" min-width="190" />
          <el-table-column label="类型" width="90" align="center">
            <template #default="{ row }">
              <el-tag :type="typeMeta[row.type]?.tag ?? 'info'" size="small">
                {{ typeMeta[row.type]?.label ?? row.type }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="权限标识" min-width="190">
            <template #default="{ row }">
              <code v-if="row.permission">{{ row.permission }}</code>
              <span v-else class="text-muted">—</span>
            </template>
          </el-table-column>
          <el-table-column label="路由 / 组件" min-width="180" show-overflow-tooltip>
            <template #default="{ row }">
              <span>{{ row.path || row.component || '—' }}</span>
            </template>
          </el-table-column>
          <el-table-column prop="sortNo" label="排序" width="80" align="center" />
          <el-table-column label="显示" width="80" align="center">
            <template #default="{ row }">{{ row.hidden === 1 ? '隐藏' : '显示' }}</template>
          </el-table-column>
          <el-table-column label="状态" width="90" align="center">
            <template #default="{ row }">
              <span class="status-dot" :class="row.status === 1 ? 'status-enabled' : 'status-disabled'">
                {{ row.status === 1 ? '正常' : '停用' }}
              </span>
            </template>
          </el-table-column>
          <el-table-column v-if="canCreate || canUpdate || canDelete" label="操作" width="230" fixed="right" align="center">
            <template #default="{ row }">
              <el-button v-if="canCreate && row.type !== 3" link type="primary" :icon="'Plus'" @click="openCreate(row.id)">
                新增子级
              </el-button>
              <el-button v-if="canUpdate" link type="primary" :icon="'Edit'" @click="openEdit(row)">编辑</el-button>
              <el-button v-if="canDelete" link type="danger" :icon="'Delete'" @click="handleDelete(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </div>

    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="540px" destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="95px">
        <el-form-item label="上级菜单" prop="parentId">
          <el-select v-model="form.parentId" placeholder="请选择上级" style="width: 100%">
            <el-option v-for="opt in parentOptions" :key="opt.id" :label="opt.name" :value="opt.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="类型" prop="type">
          <el-radio-group v-model="form.type">
            <el-radio :value="1">目录</el-radio>
            <el-radio :value="2">菜单</el-radio>
            <el-radio :value="3">按钮</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="名称" prop="name">
          <el-input v-model="form.name" placeholder="如：用户新增" />
        </el-form-item>
        <el-form-item label="权限标识" prop="permission">
          <el-input v-model="form.permission" placeholder="如：system:user:resetPassword" />
        </el-form-item>
        <el-form-item v-if="form.type !== 3" label="路由路径">
          <el-input v-model="form.path" placeholder="如：/system/user" />
        </el-form-item>
        <el-form-item v-if="form.type !== 3" label="前端组件">
          <el-input v-model="form.component" placeholder="如：system/user/index" />
        </el-form-item>
        <el-form-item v-if="form.type !== 3" label="菜单图标">
          <el-input v-model="form.icon" placeholder="如：user" />
        </el-form-item>
        <el-form-item label="排序">
          <el-input-number v-model="form.sortNo" :min="0" :max="999" />
        </el-form-item>
        <el-form-item label="是否隐藏">
          <el-radio-group v-model="form.hidden">
            <el-radio :value="0">显示</el-radio>
            <el-radio :value="1">隐藏</el-radio>
          </el-radio-group>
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
