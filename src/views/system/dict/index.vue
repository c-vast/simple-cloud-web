<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import { dictApi, type DictGroupResult, type LongId, type SysDictDTO, type SysDictVO } from '@/api'
import Pagination from '@/components/Pagination.vue'
import { useUserStore } from '@/stores/user'

const userStore = useUserStore()
const loading = ref(false)
const loadError = ref('')
const allItems = ref<SysDictDTO[]>([])
const groups = ref<DictGroupResult>({})
const selectedType = ref('')

const query = reactive({
  keyword: '',
  status: '' as '' | 0 | 1,
  page: 1,
  size: 10,
})

const canCreate = computed(() => userStore.hasPermission('system:dict:save'))
const canUpdate = computed(() => userStore.hasPermission('system:dict:update'))
const canRemove = computed(() => userStore.hasPermission('system:dict:remove'))
const canRefresh = computed(() => userStore.hasPermission('system:dict:refresh'))
const canTranslate = computed(() => userStore.hasPermission('system:dict:translate'))

const typeOptions = computed(() => Object.keys(groups.value))
const typeCards = computed(() => [
  { type: '', label: '全部类型', count: allItems.value.length },
  ...typeOptions.value.map((type) => ({
    type,
    label: type,
    count: groups.value[type]?.length ?? 0,
  })),
])

const filteredItems = computed(() => {
  const word = query.keyword.trim().toLowerCase()
  return allItems.value.filter((item) => {
    if (selectedType.value && item.dictType !== selectedType.value) return false
    if (query.status !== '' && item.status !== query.status) return false
    if (!word) return true
    return [item.dictType, item.dictCode, item.dictName, item.dictValue ?? '', item.remark ?? '']
      .some((field) => field.toLowerCase().includes(word))
  })
})

const total = computed(() => filteredItems.value.length)
const list = computed(() => {
  const start = (query.page - 1) * query.size
  return filteredItems.value.slice(start, start + query.size)
})

async function loadAll() {
  loading.value = true
  loadError.value = ''
  try {
    const [items, grouped] = await Promise.all([dictApi.listAll(), dictApi.listGroupByType()])
    allItems.value = items ?? []
    groups.value = grouped ?? {}
    if (selectedType.value && !groups.value[selectedType.value]) selectedType.value = ''
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : '加载字典数据失败'
  } finally {
    loading.value = false
  }
}

function selectType(type: string) {
  selectedType.value = type
  query.page = 1
}

function handleSearch() {
  query.page = 1
}

function handleReset() {
  query.keyword = ''
  query.status = ''
  query.page = 1
}

// ---- 新增 / 编辑字典 ----
const dialogVisible = ref(false)
const dialogTitle = ref('新增字典')
const editingId = ref<LongId | null>(null)
const formRef = ref<FormInstance>()
const form = reactive({
  dictType: '',
  dictCode: '',
  dictName: '',
  dictValue: '',
  sortNo: 0,
  status: 1,
  remark: '',
})

const rules: FormRules = {
  dictType: [{ required: true, message: '请输入或选择字典类型', trigger: 'blur' }],
  dictCode: [{ required: true, message: '请输入字典编码', trigger: 'blur' }],
  dictName: [{ required: true, message: '请输入字典名称', trigger: 'blur' }],
}

function resetForm() {
  Object.assign(form, {
    dictType: selectedType.value || '',
    dictCode: '',
    dictName: '',
    dictValue: '',
    sortNo: 0,
    status: 1,
    remark: '',
  })
  formRef.value?.clearValidate()
}

function openCreate() {
  editingId.value = null
  dialogTitle.value = '新增字典'
  resetForm()
  dialogVisible.value = true
}

function openEdit(row: SysDictDTO) {
  editingId.value = row.id
  dialogTitle.value = `编辑字典 · ${row.dictName}`
  Object.assign(form, {
    dictType: row.dictType,
    dictCode: row.dictCode,
    dictName: row.dictName,
    dictValue: row.dictValue ?? '',
    sortNo: row.sortNo ?? 0,
    status: row.status ?? 1,
    remark: row.remark ?? '',
  })
  formRef.value?.clearValidate()
  dialogVisible.value = true
}

async function handleSubmit() {
  if (!formRef.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  const payload: SysDictVO = {
    dictType: form.dictType.trim(),
    dictCode: form.dictCode.trim(),
    dictName: form.dictName.trim(),
    dictValue: form.dictValue || undefined,
    sortNo: form.sortNo,
    status: form.status,
    remark: form.remark || undefined,
    ...(editingId.value !== null ? { id: editingId.value } : {}),
  }
  try {
    if (editingId.value === null) await dictApi.save(payload)
    else await dictApi.update(payload)
    ElMessage.success(editingId.value === null ? '新增字典成功' : '更新字典成功')
    dialogVisible.value = false
    await loadAll()
  } catch {
    // 请求拦截器已统一提示错误
  }
}

async function handleDelete(row: SysDictDTO) {
  try {
    await ElMessageBox.confirm(
      `确定要删除字典「${row.dictType} / ${row.dictCode} · ${row.dictName}」吗？`,
      '删除字典',
      { type: 'warning', confirmButtonText: '确定删除', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  try {
    await dictApi.remove(row.id)
    ElMessage.success('删除成功')
    if (list.value.length === 1 && query.page > 1) query.page--
    await loadAll()
  } catch {
    // 请求拦截器已统一提示错误
  }
}

// ---- 批量新增 ----
interface BatchDraft {
  dictType: string
  dictCode: string
  dictName: string
  dictValue: string
  sortNo: number
  status: number
  remark: string
}

const batchVisible = ref(false)
const batchSubmitting = ref(false)
const batchRows = ref<BatchDraft[]>([])

function createDraft(): BatchDraft {
  return {
    dictType: selectedType.value || typeOptions.value[0] || '',
    dictCode: '',
    dictName: '',
    dictValue: '',
    sortNo: 0,
    status: 1,
    remark: '',
  }
}

function openBatchCreate() {
  batchRows.value = [createDraft()]
  batchVisible.value = true
}

async function handleBatchSubmit() {
  const validRows = batchRows.value.filter((row) => row.dictType && row.dictCode && row.dictName)
  if (validRows.length !== batchRows.value.length) {
    ElMessage.warning('请完整填写每行的字典类型、字典编码与字典名称')
    return
  }
  batchSubmitting.value = true
  try {
    const payload: SysDictVO[] = validRows.map((row) => ({
      dictType: row.dictType.trim(),
      dictCode: row.dictCode.trim(),
      dictName: row.dictName.trim(),
      dictValue: row.dictValue || undefined,
      sortNo: row.sortNo,
      status: row.status,
      remark: row.remark || undefined,
    }))
    await dictApi.batchSave(payload)
    ElMessage.success(`成功批量新增 ${payload.length} 条字典`)
    batchVisible.value = false
    await loadAll()
  } catch {
    // 请求拦截器已统一提示错误
  } finally {
    batchSubmitting.value = false
  }
}

// ---- 字典翻译测试 ----
const translateVisible = ref(false)
const translateSubmitting = ref(false)
const translateForm = reactive({ dictType: '', code: '' })
const translateResult = ref('')

function openTranslate() {
  translateForm.dictType = selectedType.value || typeOptions.value[0] || ''
  translateForm.code = ''
  translateResult.value = ''
  translateVisible.value = true
}

async function handleTranslate() {
  if (!translateForm.dictType || !translateForm.code) {
    ElMessage.warning('请输入字典类型与字典编码')
    return
  }
  translateSubmitting.value = true
  try {
    translateResult.value = (await dictApi.translate(translateForm.dictType, translateForm.code)) ?? ''
  } catch {
    translateResult.value = ''
  } finally {
    translateSubmitting.value = false
  }
}

// ---- 缓存刷新 ----
async function handleRefreshCache(all = false) {
  const targetType = all ? '' : selectedType.value
  try {
    if (all || !targetType) {
      await dictApi.refreshAllCache()
      ElMessage.success('已刷新全部字典缓存')
    } else {
      await dictApi.refreshCache(targetType)
      ElMessage.success(`已刷新「${targetType}」字典缓存`)
    }
  } catch {
    // 请求拦截器已统一提示错误
  }
}

onMounted(loadAll)
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">字典管理</h1>
        <p class="page-desc">按字典类型维护编码与名称映射，支持批量新增、翻译测试与 Redis 字典缓存刷新</p>
      </div>
      <div class="header-actions">
        <el-button v-if="canTranslate" :icon="'View'" @click="openTranslate">翻译测试</el-button>
        <el-button v-if="canCreate" type="primary" :icon="'Plus'" @click="openCreate">新增字典</el-button>
      </div>
    </div>

    <div class="dict-layout">
      <div class="page-card type-panel">
        <div class="type-panel-title">字典类型</div>
        <button
          v-for="item in typeCards"
          :key="item.type || '__all__'"
          class="type-item"
          :class="{ 'is-active': selectedType === item.type }"
          type="button"
          @click="selectType(item.type)"
        >
          <span class="type-name">{{ item.label }}</span>
          <span class="type-count">{{ item.count }}</span>
        </button>
      </div>

      <div class="page-card list-card">
        <div class="toolbar">
          <el-input
            v-model="query.keyword"
            placeholder="搜索字典类型 / 编码 / 名称"
            clearable
            style="width: 240px"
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
          <el-button v-if="canCreate" :icon="'Plus'" @click="openBatchCreate">批量新增</el-button>
          <el-button v-if="canRefresh" :icon="'RefreshRight'" @click="handleRefreshCache(false)">
            {{ selectedType ? '刷新当前类型缓存' : '刷新全部缓存' }}
          </el-button>
          <el-button v-if="canRefresh && selectedType" :icon="'Refresh'" @click="handleRefreshCache(true)">
            刷新全部缓存
          </el-button>
        </div>

        <el-alert v-if="loadError" :title="loadError" type="error" show-icon class="load-error">
          <template #default>
            <span>{{ loadError }}</span>
            <el-button link type="danger" @click="loadAll">点击重试</el-button>
          </template>
        </el-alert>

        <div class="table-wrap">
          <el-table v-loading="loading" :data="list" stripe row-key="id" empty-text="暂无字典数据">
            <el-table-column prop="id" label="ID" width="80" align="center" />
            <el-table-column prop="dictType" label="字典类型" min-width="160" show-overflow-tooltip>
              <template #default="{ row }"><code>{{ row.dictType }}</code></template>
            </el-table-column>
            <el-table-column prop="dictCode" label="字典编码" min-width="120">
              <template #default="{ row }"><code>{{ row.dictCode }}</code></template>
            </el-table-column>
            <el-table-column prop="dictName" label="字典名称" min-width="130" show-overflow-tooltip />
            <el-table-column prop="dictValue" label="字典值" min-width="110" show-overflow-tooltip>
              <template #default="{ row }">{{ row.dictValue || '—' }}</template>
            </el-table-column>
            <el-table-column prop="sortNo" label="排序" width="80" align="center" />
            <el-table-column label="状态" width="96" align="center">
              <template #default="{ row }">
                <span class="status-dot" :class="row.status === 1 ? 'status-enabled' : 'status-disabled'">
                  {{ row.status === 1 ? '正常' : '停用' }}
                </span>
              </template>
            </el-table-column>
            <el-table-column prop="remark" label="备注" min-width="160" show-overflow-tooltip>
              <template #default="{ row }">{{ row.remark || '—' }}</template>
            </el-table-column>
            <el-table-column
              v-if="canUpdate || canRemove"
              label="操作"
              width="140"
              fixed="right"
              align="center"
            >
              <template #default="{ row }">
                <el-button v-if="canUpdate" link type="primary" :icon="'Edit'" @click="openEdit(row)">编辑</el-button>
                <el-button v-if="canRemove" link type="danger" :icon="'Delete'" @click="handleDelete(row)">删除</el-button>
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
    </div>

    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="520px" destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="95px">
        <el-form-item label="字典类型" prop="dictType">
          <el-select
            v-model="form.dictType"
            filterable
            allow-create
            default-first-option
            placeholder="选择已有类型或输入新类型"
            style="width: 100%"
          >
            <el-option v-for="type in typeOptions" :key="type" :label="type" :value="type" />
          </el-select>
        </el-form-item>
        <el-form-item label="字典编码" prop="dictCode">
          <el-input v-model="form.dictCode" placeholder="如：1" />
        </el-form-item>
        <el-form-item label="字典名称" prop="dictName">
          <el-input v-model="form.dictName" placeholder="如：正常" />
        </el-form-item>
        <el-form-item label="字典值" prop="dictValue">
          <el-input v-model="form.dictValue" placeholder="选填" />
        </el-form-item>
        <el-form-item label="排序">
          <el-input-number v-model="form.sortNo" :min="0" :max="999" />
        </el-form-item>
        <el-form-item label="状态">
          <el-radio-group v-model="form.status">
            <el-radio :value="1">正常</el-radio>
            <el-radio :value="0">停用</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.remark" type="textarea" :rows="2" placeholder="选填" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmit">确定</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="batchVisible" title="批量新增字典" width="860px" destroy-on-close>
      <p class="dialog-hint">同一字典类型下编码不可重复；提交后会自动刷新对应类型的字典缓存。</p>
      <div class="batch-wrap">
        <el-table :data="batchRows" size="small" border>
          <el-table-column label="字典类型" min-width="150">
            <template #default="{ row }">
              <el-input v-model="row.dictType" placeholder="如 sys_user_sex" />
            </template>
          </el-table-column>
          <el-table-column label="字典编码" width="120">
            <template #default="{ row }"><el-input v-model="row.dictCode" placeholder="编码" /></template>
          </el-table-column>
          <el-table-column label="字典名称" width="130">
            <template #default="{ row }"><el-input v-model="row.dictName" placeholder="名称" /></template>
          </el-table-column>
          <el-table-column label="字典值" width="110">
            <template #default="{ row }"><el-input v-model="row.dictValue" placeholder="选填" /></template>
          </el-table-column>
          <el-table-column label="排序" width="80">
            <template #default="{ row }"><el-input-number v-model="row.sortNo" :min="0" :max="999" size="small" controls-position="right" /></template>
          </el-table-column>
          <el-table-column label="状态" width="95" align="center">
            <template #default="{ row }">
              <el-select v-model="row.status" size="small" style="width: 75px">
                <el-option label="正常" :value="1" />
                <el-option label="停用" :value="0" />
              </el-select>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="70" align="center">
            <template #default="{ $index }">
              <el-button link type="danger" :icon="'Delete'" @click="batchRows.splice($index, 1)" />
            </template>
          </el-table-column>
        </el-table>
        <el-button class="add-row-btn" :icon="'Plus'" @click="batchRows.push(createDraft())">添加一行</el-button>
      </div>
      <template #footer>
        <el-button @click="batchVisible = false">取消</el-button>
        <el-button type="primary" :loading="batchSubmitting" @click="handleBatchSubmit">批量保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="translateVisible" title="字典翻译测试" width="480px" destroy-on-close>
      <el-form label-width="95px">
        <el-form-item label="字典类型">
          <el-select
            v-model="translateForm.dictType"
            filterable
            allow-create
            default-first-option
            placeholder="选择或输入字典类型"
            style="width: 100%"
          >
            <el-option v-for="type in typeOptions" :key="type" :label="type" :value="type" />
          </el-select>
        </el-form-item>
        <el-form-item label="字典编码">
          <el-input v-model="translateForm.code" placeholder="请输入编码" @keyup.enter="handleTranslate" />
        </el-form-item>
      </el-form>
      <div class="translate-result">
        <span>翻译结果：</span>
        <code>{{ translateResult || '—' }}</code>
      </div>
      <p class="dialog-hint">仅翻译正常状态的字典项；停用或未匹配的编码会原样返回。</p>
      <template #footer>
        <el-button @click="translateVisible = false">关闭</el-button>
        <el-button type="primary" :loading="translateSubmitting" @click="handleTranslate">翻译</el-button>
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

.dict-layout {
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}

.type-panel {
  padding: 12px 8px;
}

.type-panel-title {
  padding: 4px 12px 10px;
  font-size: 13px;
  font-weight: 600;
  color: var(--app-muted);
}

.type-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 9px 12px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--app-text);
  font-size: 13px;
  cursor: pointer;
  text-align: left;
  transition: background-color 0.2s, color 0.2s;
}

.type-item:hover {
  background: #f3f6fc;
}

.type-item.is-active {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-weight: 600;
}

.type-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.type-count {
  font-size: 12px;
  color: #9ca3af;
  flex-shrink: 0;
}

.list-card {
  padding: 18px 18px 4px;
  min-width: 0;
}

.load-error {
  margin-bottom: 14px;
}

.dialog-hint {
  margin: 0 0 12px;
  font-size: 12px;
  color: var(--app-muted);
}

.batch-wrap {
  max-height: 380px;
  overflow: auto;
}

.add-row-btn {
  margin-top: 10px;
  width: 100%;
}

.translate-result {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  background: #f8fafc;
  border: 1px solid var(--app-border);
  border-radius: 6px;
  font-size: 13px;
}

code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  color: #475569;
  background: #f1f5f9;
  padding: 2px 6px;
  border-radius: 4px;
}

.translate-result code {
  background: transparent;
  padding: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-color-primary);
}

@media (max-width: 900px) {
  .dict-layout {
    grid-template-columns: 1fr;
  }

  .type-panel {
    display: flex;
    gap: 6px;
    overflow-x: auto;
    align-items: center;
  }

  .type-panel-title {
    padding: 0 8px 0 4px;
    white-space: nowrap;
  }

  .type-item {
    width: auto;
    white-space: nowrap;
  }
}

@media (max-width: 767px) {
  .list-card {
    padding: 14px 12px 4px;
  }
}
</style>
