<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { logApi, type OperationLogItem, type OperationLogQueryVO } from '@/api'
import Pagination from '@/components/Pagination.vue'
import { useUserStore } from '@/stores/user'
import { formatDateTime } from '@/utils/format'

const userStore = useUserStore()
const loading = ref(false)
const exporting = ref(false)
const loadError = ref('')
const list = ref<OperationLogItem[]>([])
const total = ref(0)
const detailVisible = ref(false)
const currentLog = ref<OperationLogItem | null>(null)
const canExport = computed(() => userStore.hasPermission('system:operationLog:export'))

const query = reactive({
  field: 'operator',
  keyword: '',
  module: '',
  success: '',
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

function buildQueryParams(withPaging: boolean): OperationLogQueryVO {
  const range = Array.isArray(query.dateRange) ? query.dateRange : []
  const params: OperationLogQueryVO = {
    module: query.module || undefined,
    success: query.success === '' ? undefined : query.success === 'true',
    startTime: range[0] ? `${range[0]} 00:00:00` : undefined,
    endTime: range[1] ? `${range[1]} 23:59:59` : undefined,
  }
  if (withPaging) {
    params.page = query.page
    params.size = query.size
  }
  if (query.keyword) {
    if (query.field === 'operator') params.operator = query.keyword
    else if (query.field === 'uri') params.uri = query.keyword
    else if (query.field === 'ip') params.ip = query.keyword
  }
  return params
}

async function loadList() {
  loading.value = true
  loadError.value = ''
  try {
    const res = await logApi.list(buildQueryParams(true))
    list.value = res.records ?? []
    total.value = res.total ?? 0
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : '加载日志列表失败'
  } finally {
    loading.value = false
  }
}

async function handleExport() {
  exporting.value = true
  try {
    await logApi.export(buildQueryParams(false))
  } catch {
    // 请求拦截器已统一提示错误
  } finally {
    exporting.value = false
  }
}

function handleSearch() {
  query.page = 1
  void loadList()
}

function handleReset() {
  query.field = 'operator'
  query.keyword = ''
  query.module = ''
  query.success = ''
  query.dateRange = ''
  query.page = 1
  void loadList()
}

function openDetail(row: OperationLogItem) {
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
        <p class="page-desc">查询 Simple Cloud 统一操作审计日志，支持按操作人、模块、成败与时间范围筛选</p>
      </div>
      <el-button v-if="canExport" :icon="'Download'" :loading="exporting" @click="handleExport">
        导出日志
      </el-button>
    </div>

    <div class="page-card list-card">
      <div class="toolbar">
        <el-select v-model="query.field" style="width: 110px">
          <el-option label="操作人" value="operator" />
          <el-option label="请求URI" value="uri" />
          <el-option label="客户端IP" value="ip" />
        </el-select>
        <el-input v-model="query.keyword" placeholder="请输入搜索关键字" clearable style="width: 190px" @keyup.enter="handleSearch">
          <template #prefix><el-icon><Search /></el-icon></template>
        </el-input>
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
        <el-button type="primary" :icon="'Search'" @click="handleSearch">查询</el-button>
        <el-button :icon="'Refresh'" @click="handleReset">重置</el-button>
      </div>

      <el-alert v-if="loadError" :title="loadError" type="error" show-icon class="load-error">
        <template #default>
          <span>{{ loadError }}</span>
          <el-button link type="danger" @click="loadList">点击重试</el-button>
        </template>
      </el-alert>

      <div class="table-wrap">
        <el-table v-loading="loading" :data="list" stripe row-key="id" empty-text="暂无符合条件的日志数据">
          <el-table-column prop="id" label="ID" width="80" align="center" />
          <el-table-column prop="operator" label="操作人" width="110" show-overflow-tooltip />
          <el-table-column prop="module" label="模块" width="120" show-overflow-tooltip />
          <el-table-column prop="action" label="操作动作" width="120" show-overflow-tooltip />
          <el-table-column label="方法" width="80" align="center">
            <template #default="{ row }">
              <el-tag :type="methodTagType(row.method)" size="small" effect="plain">{{ row.method }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="uri" label="请求 URI" min-width="200" show-overflow-tooltip />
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
            <template #default="{ row }">{{ row.error || '—' }}</template>
          </el-table-column>
          <el-table-column label="操作时间" min-width="160">
            <template #default="{ row }">{{ formatDateTime(row.createTime) }}</template>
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
      <el-descriptions v-if="currentLog" :column="1" border>
        <el-descriptions-item label="日志 ID">{{ currentLog.id }}</el-descriptions-item>
        <el-descriptions-item label="操作人 ID">{{ currentLog.operatorId }}</el-descriptions-item>
        <el-descriptions-item label="操作人">{{ currentLog.operator }}</el-descriptions-item>
        <el-descriptions-item label="所属模块">{{ currentLog.module }}</el-descriptions-item>
        <el-descriptions-item label="操作动作">{{ currentLog.action }}</el-descriptions-item>
        <el-descriptions-item label="请求方法">
          <el-tag :type="methodTagType(currentLog.method)" size="small">{{ currentLog.method }}</el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="请求 URI">{{ currentLog.uri }}</el-descriptions-item>
        <el-descriptions-item label="来源 IP">{{ currentLog.ip }}</el-descriptions-item>
        <el-descriptions-item label="执行结果">{{ currentLog.success ? '成功' : '失败' }}</el-descriptions-item>
        <el-descriptions-item label="耗时">{{ currentLog.costMs ?? 0 }} ms</el-descriptions-item>
        <el-descriptions-item label="请求参数（脱敏）">{{ currentLog.params || '—' }}</el-descriptions-item>
        <el-descriptions-item label="失败原因">{{ currentLog.error || '—' }}</el-descriptions-item>
        <el-descriptions-item label="操作时间">{{ formatDateTime(currentLog.createTime) }}</el-descriptions-item>
      </el-descriptions>
    </el-drawer>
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

  :deep(.el-drawer) {
    width: 100% !important;
  }
}
</style>
