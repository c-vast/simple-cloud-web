<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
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

const HIGHLIGHT_LABEL_KEYS: Record<string, string> = {
  operator: 'log.operator',
  module: 'log.module',
  action: 'log.action',
  uri: 'log.uri',
  params: 'log.params',
  error: 'log.error',
}

const MODULE_KEYS: Record<string, string> = {
  认证登录: 'log.moduleAuth',
  用户管理: 'log.moduleUser',
  角色管理: 'log.moduleRole',
  部门管理: 'log.moduleDept',
  菜单管理: 'log.moduleMenu',
  字典管理: 'log.moduleDict',
  系统管理: 'log.moduleSystem',
  安全设置: 'log.moduleSecurity',
  操作审计日志: 'log.moduleAudit',
}

const { t } = useI18n()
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

const modules = Object.keys(MODULE_KEYS)

function moduleLabel(value: string): string {
  const key = MODULE_KEYS[value]
  return key ? t(key) : value
}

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
    loadError.value = error instanceof Error ? error.message : t('log.loadFailed')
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
      t('log.syncPrompt'),
      t('log.syncTitle'),
      {
        confirmButtonText: t('log.syncConfirm'),
        cancelButtonText: t('common.cancel'),
        inputValue: '90',
        inputPattern: /^\d+$/,
        inputErrorMessage: t('log.syncInputError'),
      },
    )
    daysInput = result.value
  } catch {
    return
  }
  syncing.value = true
  try {
    const count = await logApi.sync(Number(daysInput))
    ElMessage.success(t('log.syncSuccess', { count }))
    if (isSearchMode.value) void loadList()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('log.syncFailed'))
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
    .filter(([field]) => field in HIGHLIGHT_LABEL_KEYS)
    .map(([field, fragments]) => ({ field, label: t(HIGHLIGHT_LABEL_KEYS[field] ?? field), fragments }))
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
        <h1 class="page-title">{{ t('log.title') }}</h1>
        <p class="page-desc">{{ t('log.desc') }}</p>
      </div>
      <div class="header-actions">
        <el-button
          v-if="isSearchMode && canSync"
          :icon="'RefreshLeft'"
          :loading="syncing"
          @click="handleSync"
        >
          {{ t('log.syncHistory') }}
        </el-button>
        <el-button v-if="!isSearchMode && canExport" :icon="'Download'" :loading="exporting" @click="handleExport">
          {{ t('log.export') }}
        </el-button>
      </div>
    </div>

    <div class="page-card list-card">
      <div class="mode-bar">
        <el-radio-group v-model="mode" @change="handleModeChange">
          <el-radio-button value="search">{{ t('log.modeSearch') }}</el-radio-button>
          <el-radio-button value="list">{{ t('log.modeList') }}</el-radio-button>
        </el-radio-group>
        <span v-if="isSearchMode" class="mode-tip">{{ t('log.modeSearchTip') }}</span>
        <span v-else class="mode-tip">{{ t('log.modeListTip') }}</span>
      </div>

      <div class="toolbar">
        <template v-if="isSearchMode">
          <el-input
            v-model="query.keyword"
            :placeholder="t('log.searchPlaceholder')"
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
            <el-option :label="t('log.fieldOperator')" value="operator" />
            <el-option :label="t('log.fieldUri')" value="uri" />
            <el-option :label="t('log.fieldIp')" value="ip" />
          </el-select>
          <el-input v-model="query.keyword" :placeholder="t('common.searchKeyword')" clearable style="width: 190px" @keyup.enter="handleSearch">
            <template #prefix><el-icon><Search /></el-icon></template>
          </el-input>
        </template>
        <el-select v-model="query.module" :placeholder="t('log.allModules')" clearable style="width: 140px">
          <el-option v-for="m in modules" :key="m" :label="moduleLabel(m)" :value="m" />
        </el-select>
        <el-select v-model="query.success" :placeholder="t('log.allResults')" clearable style="width: 120px">
          <el-option :label="t('common.success')" value="true" />
          <el-option :label="t('common.failure')" value="false" />
        </el-select>
        <el-date-picker
          v-model="query.dateRange"
          type="daterange"
          value-format="YYYY-MM-DD"
          :range-separator="t('log.rangeSeparator')"
          :start-placeholder="t('log.dateFrom')"
          :end-placeholder="t('log.dateTo')"
          style="width: 240px"
        />
        <el-select
          v-if="isSearchMode"
          v-model="query.sortBy"
          style="width: 130px"
          :title="hasKeyword ? '' : t('log.scoreTip')"
        >
          <el-option :label="t('log.sortByTime')" value="time" />
          <el-option :label="t('log.sortByScore')" value="score" :disabled="!hasKeyword" />
        </el-select>
        <el-button type="primary" :icon="'Search'" @click="handleSearch">{{ t('common.search') }}</el-button>
        <el-button :icon="'Refresh'" @click="handleReset">{{ t('common.reset') }}</el-button>
        <el-button
          v-if="isSearchMode"
          link
          type="primary"
          :icon="showAdvanced ? 'ArrowUp' : 'ArrowDown'"
          @click="showAdvanced = !showAdvanced"
        >
          {{ showAdvanced ? t('log.lessFilters') : t('log.moreFilters') }}
        </el-button>
      </div>

      <div v-if="isSearchMode && showAdvanced" class="advanced-filters">
        <el-input v-model="query.operator" :placeholder="t('log.advancedOperator')" clearable @keyup.enter="handleSearch" />
        <el-input v-model="query.action" :placeholder="t('log.advancedAction')" clearable @keyup.enter="handleSearch" />
        <el-input v-model="query.uri" :placeholder="t('log.advancedUri')" clearable @keyup.enter="handleSearch" />
        <el-input v-model="query.ip" :placeholder="t('log.advancedIp')" clearable @keyup.enter="handleSearch" />
      </div>

      <el-alert v-if="loadError" :title="loadError" type="error" show-icon class="load-error">
        <template #default>
          <span>{{ loadError }}</span>
          <el-button link type="danger" @click="loadList">{{ t('common.retry') }}</el-button>
          <el-button v-if="esUnavailable" link type="primary" @click="switchToList">{{ t('log.switchToList') }}</el-button>
        </template>
      </el-alert>

      <div class="table-wrap">
        <el-table v-loading="loading" :data="list" stripe row-key="id" :empty-text="t('log.emptyText')">
          <el-table-column prop="id" :label="t('common.id')" width="80" align="center" />
          <el-table-column :label="t('log.operator')" width="110" show-overflow-tooltip>
            <template #default="{ row }">
              <HighlightText :text="row.operator" :fragment="firstHighlight(row, 'operator')" />
            </template>
          </el-table-column>
          <el-table-column :label="t('log.module')" width="120" show-overflow-tooltip>
            <template #default="{ row }">
              <HighlightText :text="row.module" :fragment="firstHighlight(row, 'module')" />
            </template>
          </el-table-column>
          <el-table-column :label="t('log.action')" width="120" show-overflow-tooltip>
            <template #default="{ row }">
              <HighlightText :text="row.action" :fragment="firstHighlight(row, 'action')" />
            </template>
          </el-table-column>
          <el-table-column :label="t('log.method')" width="80" align="center">
            <template #default="{ row }">
              <el-tag :type="methodTagType(row.method)" size="small" effect="plain">{{ row.method }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column :label="t('log.uri')" min-width="200" show-overflow-tooltip>
            <template #default="{ row }">
              <HighlightText :text="row.uri" :fragment="firstHighlight(row, 'uri')" />
            </template>
          </el-table-column>
          <el-table-column prop="ip" :label="t('log.ip')" width="125" />
          <el-table-column :label="t('log.result')" width="90" align="center">
            <template #default="{ row }">
              <el-tag :type="row.success ? 'success' : 'danger'" size="small">
                {{ row.success ? t('common.success') : t('common.failure') }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column :label="t('log.cost')" width="90" align="center">
            <template #default="{ row }">{{ row.costMs ?? 0 }} ms</template>
          </el-table-column>
          <el-table-column :label="t('log.error')" min-width="150" show-overflow-tooltip>
            <template #default="{ row }">
              <HighlightText :text="row.error" :fragment="firstHighlight(row, 'error')" />
            </template>
          </el-table-column>
          <el-table-column :label="t('log.createTime')" min-width="160">
            <template #default="{ row }">{{ formatDateTime(row.createTime) }}</template>
          </el-table-column>
          <el-table-column v-if="isSearchMode && hasKeyword" :label="t('log.score')" width="90" align="center">
            <template #default="{ row }">
              {{ row.score == null ? t('common.none') : Number(row.score).toFixed(2) }}
            </template>
          </el-table-column>
          <el-table-column :label="t('common.action')" width="90" fixed="right" align="center">
            <template #default="{ row }">
              <el-button link type="primary" :icon="'View'" @click="openDetail(row)">{{ t('log.detail') }}</el-button>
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

    <el-drawer v-model="detailVisible" :title="t('log.detailTitle')" size="460px">
      <div v-if="matchedFields.length" class="highlight-summary">
        <div class="highlight-summary-title">{{ t('log.highlightSummary') }}</div>
        <div v-for="item in matchedFields" :key="item.field" class="highlight-summary-item">
          <span class="highlight-summary-label">{{ item.label }}</span>
          <HighlightText :fragments="item.fragments" />
        </div>
      </div>
      <el-descriptions v-if="currentLog" :column="1" border>
        <el-descriptions-item :label="t('log.logId')">{{ currentLog.id }}</el-descriptions-item>
        <el-descriptions-item :label="t('log.operatorId')">{{ currentLog.operatorId }}</el-descriptions-item>
        <el-descriptions-item :label="t('log.operator')">
          <HighlightText :text="currentLog.operator" :fragment="firstHighlight(currentLog, 'operator')" />
        </el-descriptions-item>
        <el-descriptions-item :label="t('log.module')">
          <HighlightText :text="currentLog.module" :fragment="firstHighlight(currentLog, 'module')" />
        </el-descriptions-item>
        <el-descriptions-item :label="t('log.action')">
          <HighlightText :text="currentLog.action" :fragment="firstHighlight(currentLog, 'action')" />
        </el-descriptions-item>
        <el-descriptions-item :label="t('log.requestMethod')">
          <el-tag :type="methodTagType(currentLog.method)" size="small">{{ currentLog.method }}</el-tag>
        </el-descriptions-item>
        <el-descriptions-item :label="t('log.uri')">
          <HighlightText :text="currentLog.uri" :fragment="firstHighlight(currentLog, 'uri')" />
        </el-descriptions-item>
        <el-descriptions-item :label="t('log.sourceIp')">{{ currentLog.ip }}</el-descriptions-item>
        <el-descriptions-item :label="t('log.executionResult')">{{ currentLog.success ? t('common.success') : t('common.failure') }}</el-descriptions-item>
        <el-descriptions-item :label="t('log.cost')">{{ currentLog.costMs ?? 0 }} ms</el-descriptions-item>
        <el-descriptions-item :label="t('log.params')">
          <HighlightText
            :text="currentLog.params"
            :fragments="highlightFragments(currentLog, 'params')"
          />
        </el-descriptions-item>
        <el-descriptions-item :label="t('log.error')">
          <HighlightText
            :text="currentLog.error"
            :fragments="highlightFragments(currentLog, 'error')"
          />
        </el-descriptions-item>
        <el-descriptions-item :label="t('log.createTime')">{{ formatDateTime(currentLog.createTime) }}</el-descriptions-item>
        <el-descriptions-item v-if="isSearchMode && (currentLog as OperationLogSearchResultVO).score != null" :label="t('log.score')">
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
