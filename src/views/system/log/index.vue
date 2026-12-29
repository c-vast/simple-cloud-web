<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  logApi,
  type OperationLogItem,
  type OperationLogQueryVO,
  type OperationLogSearchResultVO,
  type OperationLogSearchVO,
} from '@/api'
import HighlightText from '@/components/HighlightText.vue'
import Pagination from '@/components/Pagination.vue'
import { useUserStore } from '@/stores/user'
import { formatDateTime } from '@/utils/format'

type LogMode = 'search' | 'list'
type LogRow = OperationLogItem | OperationLogSearchResultVO

const HIGHLIGHT_LABELS: Record<string, string> = {
  operator: '操作人',
  module: '所属模块',
  action: '操作动作',
  uri: '请求 URI',
  params: '请求参数（脱敏）',
  error: '失败原因',
}

const userStore = useUserStore()
const loading = ref(false)
const exporting = ref(false)
const syncing = ref(false)
const loadError = ref('')
const esUnavailable = ref(false)
const mode = ref<LogMode>('search')
const showAdvanced = ref(false)
const list = ref<LogRow[]>([])
const total = ref(0)
const detailVisible = ref(false)
const currentLog = ref<LogRow | null>(null)
const isSearchMode = computed(() => mode.value === 'search')
const canExport = computed(() => userStore.hasPermission('system:operationLog:export'))
const canSync = computed(() => userStore.hasPermission('system:operationLog:list'))
const hasKeyword = computed(() => Boolean(query.keyword.trim()))

const query = reactive({
  field: 'operator',
  keyword: '',
  operator: '',
  action: '',
  uri: '',
  ip: '',
  module: '',
  success: '',
  sortBy: 'time' as 'time' | 'score',
  dateRange: '' as string | string[],
  page: 1,
  size: 10,
})

const modules = ['认证登录', '用户管理', '角色管理', '部门管理', '菜单管理', '字典管理', '系统管理', '安全设置', '操作审计日志']

function methodTagType(method: string) {
  switch (method) {
    case 'GET': return 'success'
    case 'POST': return 'primary'
    case 'PUT': return 'warning'
    case 'DELETE': return 'danger'
    default: return 'info'
  }
}

function dateRangeFilter() {
  const range = Array.isArray(query.dateRange) ? query.dateRange : []
  return {
    startTime: range[0] ? `${range[0]} 00:00:00` : undefined,
    endTime: range[1] ? `${range[1]} 23:59:59` : undefined,
  }
}

function buildListParams(withPaging: boolean): OperationLogQueryVO {
  const params: OperationLogQueryVO = {
    module: query.module || undefined,
    success: query.success === '' ? undefined : query.success === 'true',
    ...dateRangeFilter(),
  }
  if (withPaging) {
    params.page = query.page
    params.size = query.size
  }
  if (query.keyword.trim()) {
    if (query.field === 'operator') params.operator = query.keyword.trim()
    else if (query.field === 'uri') params.uri = query.keyword.trim()
    else if (query.field === 'ip') params.ip = query.keyword.trim()
  }
  return params
}

/** 全文检索条件：keyword 匹配 8 个字段，可与结构化条件组合筛选 */
function buildSearchParams(): OperationLogSearchVO {
  return {
    page: query.page,
    size: query.size,
    keyword: query.keyword.trim() || undefined,
    sortBy: query.sortBy,
    operator: query.operator.trim() || undefined,
    action: query.action.trim() || undefined,
    uri: query.uri.trim() || undefined,
    ip: query.ip.trim() || undefined,
    module: query.module || undefined,
    success: query.success === '' ? undefined : query.success === 'true',
    ...dateRangeFilter(),
  }
}

async function loadList() {
  loading.value = true
  loadError.value = ''
  esUnavailable.value = false
  try {
    const res = isSearchMode.value
      ? await logApi.search(buildSearchParams())
      : await logApi.list(buildListParams(true))
    list.value = res.records ?? []
    total.value = res.total ?? 0
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : '加载日志列表失败'
    esUnavailable.value = isSearchMode.value
  } finally {
    loading.value = false
  }
}

async function handleExport() {
  if (isSearchMode.value) return
  exporting.value = true
  try {
    await logApi.export(buildListParams(false))
  } catch {
    // 请求拦截器已统一提示错误
  } finally {
    exporting.value = false
  }
}

async function handleSync() {
  let daysInput: string
  try {
    const result = await ElMessageBox.prompt(
      '从 MySQL 批量同步近 N 天历史操作日志到 Elasticsearch；输入 0 表示同步全部历史日志。',
      '同步历史日志',
      {
        confirmButtonText: '开始同步',
        cancelButtonText: '取消',
        inputValue: '90',
        inputPattern: /^\d+$/,
        inputErrorMessage: '请输入非负整数天数',
      },
    )
    daysInput = result.value
  } catch {
    return
  }
  syncing.value = true
  try {
    const count = await logApi.sync(Number(daysInput))
    ElMessage.success(`同步完成，共写入 ${count} 条日志`)
    if (isSearchMode.value) void loadList()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '同步历史日志失败')
  } finally {
    syncing.value = false
  }
}

function handleModeChange() {
  query.page = 1
  if (query.sortBy === 'score' && !hasKeyword.value) query.sortBy = 'time'
  void loadList()
}

function handleSearch() {
  query.page = 1
  void loadList()
}

function handleReset() {
  query.field = 'operator'
  query.keyword = ''
  query.operator = ''
  query.action = ''
  query.uri = ''
  query.ip = ''
  query.module = ''
  query.success = ''
  query.sortBy = 'time'
  query.dateRange = ''
  query.page = 1
  showAdvanced.value = false
  void loadList()
}

function switchToList() {
  mode.value = 'list'
  query.page = 1
  void loadList()
}

function firstHighlight(row: LogRow, field: string): string | undefined {
  return (row as OperationLogSearchResultVO).highlights?.[field]?.[0]
}

function highlightFragments(row: LogRow, field: string): string[] | undefined {
  return (row as OperationLogSearchResultVO).highlights?.[field]
}

const matchedFields = computed(() => {
  const highlights = (currentLog.value as OperationLogSearchResultVO | null)?.highlights
  if (!highlights) return []
  return Object.entries(highlights)
    .filter(([field]) => field in HIGHLIGHT_LABELS)
    .map(([field, fragments]) => ({ field, label: HIGHLIGHT_LABELS[field], fragments }))
})

function openDetail(row: LogRow) {
  currentLog.value = row
  detailVisible.value = true
}

onMounted(loadList)
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">操作日志</h1>
        <p class="page-desc">基于 Elasticsearch 全文检索 Simple Cloud 操作审计日志，支持关键词高亮、结构化筛选、相关度排序与历史同步</p>
      </div>
      <div class="header-actions">
        <el-button
          v-if="isSearchMode && canSync"
          :icon="'RefreshLeft'"
          :loading="syncing"
          @click="handleSync"
        >
          同步历史日志
        </el-button>
        <el-button v-if="!isSearchMode && canExport" :icon="'Download'" :loading="exporting" @click="handleExport">
          导出日志
        </el-button>
      </div>
    </div>

    <div class="page-card list-card">
      <div class="mode-bar">
        <el-radio-group v-model="mode" @change="handleModeChange">
          <el-radio-button value="search">全文检索（ES）</el-radio-button>
          <el-radio-button value="list">数据库列表</el-radio-button>
        </el-radio-group>
        <span v-if="isSearchMode" class="mode-tip">关键词匹配操作人、模块、动作、URI、脱敏参数、错误原因、IP 与 HTTP 方法</span>
        <span v-else class="mode-tip">直接查询 MySQL 审计日志主存储，支持按字段精确/模糊筛选与导出</span>
      </div>

      <div class="toolbar">
        <template v-if="isSearchMode">
          <el-input
            v-model="query.keyword"
            placeholder="全文检索关键词，如：删除用户"
            clearable
            style="width: 300px"
            @keyup.enter="handleSearch"
            @clear="handleSearch"
          >
            <template #prefix><el-icon><Search /></el-icon></template>
          </el-input>
        </template>
        <template v-else>
          <el-select v-model="query.field" style="width: 110px">
            <el-option label="操作人" value="operator" />
            <el-option label="请求URI" value="uri" />
            <el-option label="客户端IP" value="ip" />
          </el-select>
          <el-input v-model="query.keyword" placeholder="请输入搜索关键字" clearable style="width: 190px" @keyup.enter="handleSearch">
            <template #prefix><el-icon><Search /></el-icon></template>
          </el-input>
        </template>
        <el-select v-model="query.module" placeholder="全部模块" clearable style="width: 140px">
          <el-option v-for="m in modules" :key="m" :label="m" :value="m" />
        </el-select>
        <el-select v-model="query.success" placeholder="全部结果" clearable style="width: 120px">
          <el-option label="成功" value="true" />
          <el-option label="失败" value="false" />
        </el-select>
        <el-date-picker
          v-model="query.dateRange"
          type="daterange"
          value-format="YYYY-MM-DD"
          range-separator="至"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          style="width: 240px"
        />
        <el-select
          v-if="isSearchMode"
          v-model="query.sortBy"
          style="width: 130px"
          :title="hasKeyword ? '' : '相关度排序仅在输入关键词时生效'"
        >
          <el-option label="按时间排序" value="time" />
          <el-option label="按相关度排序" value="score" :disabled="!hasKeyword" />
        </el-select>
        <el-button type="primary" :icon="'Search'" @click="handleSearch">查询</el-button>
        <el-button :icon="'Refresh'" @click="handleReset">重置</el-button>
        <el-button
          v-if="isSearchMode"
          link
          type="primary"
          :icon="showAdvanced ? 'ArrowUp' : 'ArrowDown'"
          @click="showAdvanced = !showAdvanced"
        >
          {{ showAdvanced ? '收起条件' : '更多条件' }}
        </el-button>
      </div>

      <div v-if="isSearchMode && showAdvanced" class="advanced-filters">
        <el-input v-model="query.operator" placeholder="操作人（模糊）" clearable @keyup.enter="handleSearch" />
        <el-input v-model="query.action" placeholder="操作动作（精确）" clearable @keyup.enter="handleSearch" />
        <el-input v-model="query.uri" placeholder="请求 URI（模糊）" clearable @keyup.enter="handleSearch" />
        <el-input v-model="query.ip" placeholder="客户端 IP（精确）" clearable @keyup.enter="handleSearch" />
      </div>

      <el-alert v-if="loadError" :title="loadError" type="error" show-icon class="load-error">
        <template #default>
          <span>{{ loadError }}</span>
          <el-button link type="danger" @click="loadList">点击重试</el-button>
          <el-button v-if="esUnavailable" link type="primary" @click="switchToList">切换到数据库列表</el-button>
        </template>
      </el-alert>

      <div class="table-wrap">
        <el-table v-loading="loading" :data="list" stripe row-key="id" empty-text="暂无符合条件的日志数据">
          <el-table-column prop="id" label="ID" width="80" align="center" />
          <el-table-column label="操作人" width="110" show-overflow-tooltip>
            <template #default="{ row }">
              <HighlightText :text="row.operator" :fragment="firstHighlight(row, 'operator')" />
            </template>
          </el-table-column>
          <el-table-column label="模块" width="120" show-overflow-tooltip>
            <template #default="{ row }">
              <HighlightText :text="row.module" :fragment="firstHighlight(row, 'module')" />
            </template>
          </el-table-column>
          <el-table-column label="操作动作" width="120" show-overflow-tooltip>
            <template #default="{ row }">
              <HighlightText :text="row.action" :fragment="firstHighlight(row, 'action')" />
            </template>
          </el-table-column>
          <el-table-column label="方法" width="80" align="center">
            <template #default="{ row }">
              <el-tag :type="methodTagType(row.method)" size="small" effect="plain">{{ row.method }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="请求 URI" min-width="200" show-overflow-tooltip>
            <template #default="{ row }">
              <HighlightText :text="row.uri" :fragment="firstHighlight(row, 'uri')" />
            </template>
          </el-table-column>
          <el-table-column prop="ip" label="IP 地址" width="125" />
          <el-table-column label="结果" width="90" align="center">
            <template #default="{ row }">
              <el-tag :type="row.success ? 'success' : 'danger'" size="small">
                {{ row.success ? '成功' : '失败' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="耗时" width="90" align="center">
            <template #default="{ row }">{{ row.costMs ?? 0 }} ms</template>
          </el-table-column>
          <el-table-column label="失败原因" min-width="150" show-overflow-tooltip>
            <template #default="{ row }">
              <HighlightText :text="row.error" :fragment="firstHighlight(row, 'error')" />
            </template>
          </el-table-column>
          <el-table-column label="操作时间" min-width="160">
            <template #default="{ row }">{{ formatDateTime(row.createTime) }}</template>
          </el-table-column>
          <el-table-column v-if="isSearchMode && hasKeyword" label="相关度" width="90" align="center">
            <template #default="{ row }">
              {{ row.score == null ? '—' : Number(row.score).toFixed(2) }}
            </template>
          </el-table-column>
          <el-table-column label="操作" width="90" fixed="right" align="center">
            <template #default="{ row }">
              <el-button link type="primary" :icon="'View'" @click="openDetail(row)">详情</el-button>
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

    <el-drawer v-model="detailVisible" title="日志详情" size="460px">
      <div v-if="matchedFields.length" class="highlight-summary">
        <div class="highlight-summary-title">命中高亮片段</div>
        <div v-for="item in matchedFields" :key="item.field" class="highlight-summary-item">
          <span class="highlight-summary-label">{{ item.label }}</span>
          <HighlightText :fragments="item.fragments" />
        </div>
      </div>
      <el-descriptions v-if="currentLog" :column="1" border>
        <el-descriptions-item label="日志 ID">{{ currentLog.id }}</el-descriptions-item>
        <el-descriptions-item label="操作人 ID">{{ currentLog.operatorId }}</el-descriptions-item>
        <el-descriptions-item label="操作人">
          <HighlightText :text="currentLog.operator" :fragment="firstHighlight(currentLog, 'operator')" />
        </el-descriptions-item>
        <el-descriptions-item label="所属模块">
          <HighlightText :text="currentLog.module" :fragment="firstHighlight(currentLog, 'module')" />
        </el-descriptions-item>
        <el-descriptions-item label="操作动作">
          <HighlightText :text="currentLog.action" :fragment="firstHighlight(currentLog, 'action')" />
        </el-descriptions-item>
        <el-descriptions-item label="请求方法">
          <el-tag :type="methodTagType(currentLog.method)" size="small">{{ currentLog.method }}</el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="请求 URI">
          <HighlightText :text="currentLog.uri" :fragment="firstHighlight(currentLog, 'uri')" />
        </el-descriptions-item>
        <el-descriptions-item label="来源 IP">{{ currentLog.ip }}</el-descriptions-item>
        <el-descriptions-item label="执行结果">{{ currentLog.success ? '成功' : '失败' }}</el-descriptions-item>
        <el-descriptions-item label="耗时">{{ currentLog.costMs ?? 0 }} ms</el-descriptions-item>
        <el-descriptions-item label="请求参数（脱敏）">
          <HighlightText
            :text="currentLog.params"
            :fragments="highlightFragments(currentLog, 'params')"
          />
        </el-descriptions-item>
        <el-descriptions-item label="失败原因">
          <HighlightText
            :text="currentLog.error"
            :fragments="highlightFragments(currentLog, 'error')"
          />
        </el-descriptions-item>
        <el-descriptions-item label="操作时间">{{ formatDateTime(currentLog.createTime) }}</el-descriptions-item>
        <el-descriptions-item v-if="isSearchMode && (currentLog as OperationLogSearchResultVO).score != null" label="相关度">
          {{ Number((currentLog as OperationLogSearchResultVO).score).toFixed(4) }}
        </el-descriptions-item>
      </el-descriptions>
    </el-drawer>
  </div>
</template>

<style scoped>
.list-card {
  padding: 18px 18px 4px;
}

.mode-bar {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  margin-bottom: 16px;
}

.mode-tip {
  font-size: 12px;
  color: var(--app-muted);
}

.advanced-filters {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  margin: -4px 0 16px;
}

.advanced-filters .el-input {
  width: 190px;
}

.load-error {
  margin-bottom: 14px;
}

.highlight-summary {
  padding: 12px 14px;
  margin-bottom: 16px;
  background: #fffbeb;
  border: 1px solid #fde68a;
  border-radius: 8px;
}

.highlight-summary-title {
  font-size: 13px;
  font-weight: 600;
  color: #92400e;
  margin-bottom: 8px;
}

.highlight-summary-item {
  display: flex;
  gap: 8px;
  font-size: 13px;
  line-height: 1.7;
  word-break: break-all;
}

.highlight-summary-label {
  flex: 0 0 96px;
  color: var(--app-muted);
}

@media (max-width: 767px) {
  .list-card {
    padding: 14px 12px 4px;
  }

  .advanced-filters .el-input {
    width: 100%;
  }

  :deep(.el-drawer) {
    width: 100% !important;
  }
}
</style>
