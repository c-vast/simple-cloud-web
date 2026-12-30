<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import {
  deptApi,
  noticeApi,
  roleApi,
  userApi,
  type LongId,
  type NoticeAnnouncementDTO,
  type NoticeCategory,
  type NoticeChannel,
  type NoticePriority,
  type NoticeQueryVO,
  type NoticeSaveVO,
  type NoticeScopeType,
  type NoticeStatsDTO,
  type NoticeStatus,
} from '@/api'
import Pagination from '@/components/Pagination.vue'
import { useUserStore } from '@/stores/user'
import { formatDateTime, parseTimestamp } from '@/utils/format'

const { t } = useI18n()
const userStore = useUserStore()

const CATEGORIES: NoticeCategory[] = ['SYSTEM', 'BUSINESS', 'MAINTENANCE', 'SECURITY', 'ACTIVITY']
const CHANNELS: NoticeChannel[] = ['IN_APP', 'EMAIL', 'SMS']
const PRIORITIES: NoticePriority[] = [1, 2, 3, 4]
const SCOPE_TYPES: NoticeScopeType[] = ['ALL', 'USER', 'ROLE', 'DEPT']
const STATUSES: NoticeStatus[] = ['DRAFT', 'SCHEDULED', 'PUBLISHED', 'REVOKED', 'EXPIRED']

const canCreate = computed(() => userStore.hasPermission('notice:announcement:save'))
const canUpdate = computed(() => userStore.hasPermission('notice:announcement:update'))
const canRemove = computed(() => userStore.hasPermission('notice:announcement:remove'))
const canPublish = computed(() => userStore.hasPermission('notice:announcement:publish'))
const canRevoke = computed(() => userStore.hasPermission('notice:announcement:revoke'))
const canRetry = computed(() => userStore.hasPermission('notice:announcement:retry'))

const loading = ref(false)
const list = ref<NoticeAnnouncementDTO[]>([])
const total = ref(0)
const loadError = ref('')

const query = reactive({
  keyword: '',
  category: '' as NoticeCategory | '',
  priority: '' as NoticePriority | '',
  status: '' as NoticeStatus | '',
  scopeType: '' as NoticeScopeType | '',
  page: 1,
  size: 10,
})

const dialogVisible = ref(false)
const dialogLoading = ref(false)
const editingId = ref<LongId | null>(null)
const formRef = ref<FormInstance>()
const form = reactive({
  title: '',
  content: '',
  category: 'SYSTEM' as NoticeCategory,
  priority: 3 as NoticePriority,
  scopeType: 'ALL' as NoticeScopeType,
  scopeTargets: [] as LongId[],
  channels: ['IN_APP'] as NoticeChannel[],
  pinned: 0,
  effectiveStart: null as number | string | null,
  effectiveEnd: null as number | string | null,
})

const targetOptions = ref<{ value: LongId; label: string }[]>([])
const targetLoading = ref(false)

const rules: FormRules = {
  title: [
    { required: true, message: t('notice.titleRequired'), trigger: 'blur' },
    { max: 128, message: t('notice.titleTooLong'), trigger: 'blur' },
  ],
  content: [{ required: true, message: t('notice.contentRequired'), trigger: 'blur' }],
  category: [{ required: true, message: t('notice.categoryRequired'), trigger: 'change' }],
  priority: [{ required: true, message: t('notice.priorityRequired'), trigger: 'change' }],
  scopeType: [{ required: true, message: t('notice.scopeRequired'), trigger: 'change' }],
  channels: [
    { type: 'array', min: 1, message: t('notice.channelsRequired'), trigger: 'change' },
  ],
  scopeTargets: [
    {
      validator: (_rule, value: LongId[], callback) => {
        if (form.scopeType !== 'ALL' && (!value || !value.length)) {
          callback(new Error(t('notice.targetsRequired')))
        } else {
          callback()
        }
      },
      trigger: 'change',
    },
  ],
  effectiveEnd: [
    {
      validator: (_rule, value: number | string | null, callback) => {
        if (value && form.effectiveStart && Number(value) <= Number(form.effectiveStart)) {
          callback(new Error(t('notice.timeInvalid')))
        } else {
          callback()
        }
      },
      trigger: 'change',
    },
  ],
}

const detailVisible = ref(false)
const detail = ref<NoticeAnnouncementDTO | null>(null)
const stats = ref<NoticeStatsDTO | null>(null)
const detailLoading = ref(false)

function categoryLabel(code?: string) {
  return code ? t(`notice.categoryLabels.${code}`) : t('common.none')
}
function priorityLabel(code?: number) {
  return code ? t(`notice.priorityLabels.${code}`) : t('common.none')
}
function statusLabel(code?: string) {
  return code ? t(`notice.statusLabels.${code}`) : t('common.none')
}
function scopeLabel(code?: string) {
  return code ? t(`notice.scopeLabels.${code}`) : t('common.none')
}
function channelLabel(code: string) {
  return t(`notice.channelLabels.${code}`)
}

function categoryTagType(code?: string) {
  switch (code) {
    case 'SYSTEM': return 'primary'
    case 'BUSINESS': return 'success'
    case 'MAINTENANCE': return 'warning'
    case 'SECURITY': return 'danger'
    default: return 'info'
  }
}
function priorityTagType(code?: number) {
  if (code === 1) return 'danger'
  if (code === 2) return 'warning'
  if (code === 3) return 'primary'
  return 'info'
}
function statusTagType(code?: string) {
  switch (code) {
    case 'PUBLISHED': return 'success'
    case 'SCHEDULED': return 'warning'
    case 'REVOKED': return 'danger'
    default: return 'info'
  }
}

function buildQueryParams(): NoticeQueryVO {
  return {
    page: query.page,
    size: query.size,
    keyword: query.keyword.trim() || undefined,
    category: query.category || undefined,
    priority: query.priority === '' ? undefined : query.priority,
    status: query.status || undefined,
    scopeType: query.scopeType || undefined,
  }
}

async function loadList() {
  loading.value = true
  loadError.value = ''
  try {
    const res = await noticeApi.list(buildQueryParams())
    list.value = res.records ?? []
    total.value = res.total ?? 0
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : t('notice.loadFailed')
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  query.page = 1
  void loadList()
}

function handleReset() {
  query.keyword = ''
  query.category = ''
  query.priority = ''
  query.status = ''
  query.scopeType = ''
  query.page = 1
  void loadList()
}

function flattenDepts(nodes: { id: LongId; deptName: string; children?: unknown[] }[]) {
  const result: { value: LongId; label: string }[] = []
  for (const node of nodes) {
    result.push({ value: node.id, label: node.deptName })
    if (Array.isArray(node.children)) {
      result.push(...flattenDepts(node.children as typeof nodes))
    }
  }
  return result
}

async function loadTargetOptions() {
  if (form.scopeType === 'ALL' || targetOptions.value.length) return
  targetLoading.value = true
  try {
    if (form.scopeType === 'USER') {
      const res = await userApi.list({ page: 1, size: 200, enable: 1 })
      targetOptions.value = (res.records ?? []).map((u) => ({
        value: u.id,
        label: `${u.nickname || u.username} (${u.username})`,
      }))
    } else if (form.scopeType === 'ROLE') {
      const roles = await roleApi.listAll()
      targetOptions.value = (roles ?? []).map((r) => ({ value: r.id, label: r.roleName }))
    } else if (form.scopeType === 'DEPT') {
      const depts = await deptApi.listTree()
      targetOptions.value = flattenDepts(depts ?? [])
    }
  } catch {
    // 请求拦截器已统一提示错误
  } finally {
    targetLoading.value = false
  }
}

function handleScopeChange() {
  form.scopeTargets = []
  targetOptions.value = []
  formRef.value?.clearValidate('scopeTargets')
  void loadTargetOptions()
}

function resetForm() {
  editingId.value = null
  form.title = ''
  form.content = ''
  form.category = 'SYSTEM'
  form.priority = 3
  form.scopeType = 'ALL'
  form.scopeTargets = []
  form.channels = ['IN_APP']
  form.pinned = 0
  form.effectiveStart = null
  form.effectiveEnd = null
  targetOptions.value = []
  formRef.value?.clearValidate()
}

function handleCreate() {
  resetForm()
  dialogVisible.value = true
}

async function handleEdit(row: NoticeAnnouncementDTO) {
  resetForm()
  dialogLoading.value = true
  try {
    const detailData = await noticeApi.getById(row.id)
    editingId.value = detailData.id
    form.title = detailData.title
    form.content = detailData.content
    form.category = detailData.category
    form.priority = detailData.priority
    form.scopeType = detailData.scopeType
    form.scopeTargets = detailData.scopeTargets ?? []
    form.channels = detailData.channels ?? ['IN_APP']
    form.pinned = detailData.pinned ?? 0
    form.effectiveStart = parseTimestamp(detailData.effectiveStart)
    form.effectiveEnd = parseTimestamp(detailData.effectiveEnd)
    await loadTargetOptions()
    if (form.scopeType !== 'ALL' && form.scopeTargets.length) {
      const known = new Set(targetOptions.value.map((o) => String(o.value)))
      for (const id of form.scopeTargets) {
        if (!known.has(String(id))) {
          targetOptions.value.push({ value: id, label: `${t('notice.targetFallback')} #${id}` })
        }
      }
    }
    dialogVisible.value = true
  } catch {
    // 请求拦截器已统一提示错误
  } finally {
    dialogLoading.value = false
  }
}

function buildPayload(): NoticeSaveVO {
  return {
    id: editingId.value ?? undefined,
    title: form.title.trim(),
    content: form.content.trim(),
    category: form.category,
    priority: form.priority,
    scopeType: form.scopeType,
    scopeTargets: form.scopeType === 'ALL' ? undefined : form.scopeTargets,
    channels: form.channels,
    pinned: form.pinned,
    effectiveStart: form.effectiveStart ? Number(form.effectiveStart) : null,
    effectiveEnd: form.effectiveEnd ? Number(form.effectiveEnd) : null,
  }
}

async function submitForm() {
  if (!formRef.value) return
  try {
    await formRef.value.validate()
  } catch {
    return
  }
  dialogLoading.value = true
  try {
    const payload = buildPayload()
    if (editingId.value) {
      await noticeApi.update(payload)
      ElMessage.success(t('notice.updateSuccess'))
    } else {
      await noticeApi.create(payload)
      ElMessage.success(t('notice.createSuccess'))
    }
    dialogVisible.value = false
    void loadList()
  } catch {
    // 请求拦截器已统一提示错误
  } finally {
    dialogLoading.value = false
  }
}

async function handlePublish(row: NoticeAnnouncementDTO) {
  try {
    await ElMessageBox.confirm(t('notice.publishConfirm', { title: row.title }), t('notice.publishTitle'), {
      confirmButtonText: t('common.confirm'),
      cancelButtonText: t('common.cancel'),
      type: 'warning',
    })
  } catch {
    return
  }
  try {
    const message = await noticeApi.publish(row.id)
    ElMessage.success(message || t('notice.publishSuccess'))
    void loadList()
  } catch {
    // 请求拦截器已统一提示错误
  }
}

async function handleRevoke(row: NoticeAnnouncementDTO) {
  try {
    await ElMessageBox.confirm(t('notice.revokeConfirm', { title: row.title }), t('notice.revokeTitle'), {
      confirmButtonText: t('common.confirm'),
      cancelButtonText: t('common.cancel'),
      type: 'warning',
    })
  } catch {
    return
  }
  try {
    await noticeApi.revoke(row.id)
    ElMessage.success(t('notice.revokeSuccess'))
    void loadList()
  } catch {
    // 请求拦截器已统一提示错误
  }
}

async function handleRemove(row: NoticeAnnouncementDTO) {
  try {
    await ElMessageBox.confirm(t('notice.deleteConfirm', { title: row.title }), t('notice.deleteTitle'), {
      confirmButtonText: t('common.confirm'),
      cancelButtonText: t('common.cancel'),
      type: 'warning',
    })
  } catch {
    return
  }
  try {
    await noticeApi.remove(row.id)
    ElMessage.success(t('common.deleteSuccess'))
    void loadList()
  } catch {
    // 请求拦截器已统一提示错误
  }
}

async function handleRetryPush(row?: NoticeAnnouncementDTO) {
  const message = row ? t('notice.retryConfirm', { title: row.title }) : t('notice.retryAllConfirm')
  try {
    await ElMessageBox.confirm(message, t('notice.retryTitle'), {
      confirmButtonText: t('common.confirm'),
      cancelButtonText: t('common.cancel'),
      type: 'warning',
    })
  } catch {
    return
  }
  try {
    const count = await noticeApi.retryPush(row?.id)
    ElMessage.success(t('notice.retrySuccess', { count }))
    if (detailVisible.value && detail.value && (!row || String(detail.value.id) === String(row.id))) {
      stats.value = await noticeApi.stats(detail.value.id)
    }
    void loadList()
  } catch {
    // 请求拦截器已统一提示错误
  }
}

async function openDetail(row: NoticeAnnouncementDTO) {
  detailLoading.value = true
  detail.value = null
  stats.value = null
  detailVisible.value = true
  try {
    const [detailData, statsData] = await Promise.all([
      noticeApi.getById(row.id),
      noticeApi.stats(row.id),
    ])
    detail.value = detailData
    stats.value = statsData
  } catch {
    // 请求拦截器已统一提示错误
  } finally {
    detailLoading.value = false
  }
}

onMounted(loadList)
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">{{ t('notice.manageTitle') }}</h1>
        <p class="page-desc">{{ t('notice.manageDesc') }}</p>
      </div>
      <div class="header-actions">
        <el-button
          v-if="canRetry"
          :icon="'RefreshLeft'"
          @click="handleRetryPush()"
        >
          {{ t('notice.retryAll') }}
        </el-button>
        <el-button v-if="canCreate" type="primary" :icon="'Plus'" @click="handleCreate">
          {{ t('notice.create') }}
        </el-button>
      </div>
    </div>

    <div class="page-card list-card">
      <div class="toolbar">
        <el-input
          v-model="query.keyword"
          :placeholder="t('notice.searchPlaceholder')"
          clearable
          style="width: 240px"
          @keyup.enter="handleSearch"
          @clear="handleSearch"
        >
          <template #prefix><el-icon><Search /></el-icon></template>
        </el-input>
        <el-select v-model="query.category" :placeholder="t('notice.allCategories')" clearable style="width: 130px">
          <el-option v-for="c in CATEGORIES" :key="c" :label="categoryLabel(c)" :value="c" />
        </el-select>
        <el-select v-model="query.priority" :placeholder="t('notice.allPriorities')" clearable style="width: 120px">
          <el-option v-for="p in PRIORITIES" :key="p" :label="priorityLabel(p)" :value="p" />
        </el-select>
        <el-select v-model="query.status" :placeholder="t('notice.allStatuses')" clearable style="width: 120px">
          <el-option v-for="s in STATUSES" :key="s" :label="statusLabel(s)" :value="s" />
        </el-select>
        <el-select v-model="query.scopeType" :placeholder="t('notice.allScopes')" clearable style="width: 130px">
          <el-option v-for="s in SCOPE_TYPES" :key="s" :label="scopeLabel(s)" :value="s" />
        </el-select>
        <el-button type="primary" :icon="'Search'" @click="handleSearch">{{ t('common.search') }}</el-button>
        <el-button :icon="'Refresh'" @click="handleReset">{{ t('common.reset') }}</el-button>
      </div>

      <el-alert v-if="loadError" :title="loadError" type="error" show-icon class="load-error">
        <template #default>
          <span>{{ loadError }}</span>
          <el-button link type="danger" @click="loadList">{{ t('common.retry') }}</el-button>
        </template>
      </el-alert>

      <div class="table-wrap">
        <el-table v-loading="loading" :data="list" stripe row-key="id" :empty-text="t('notice.emptyList')">
          <el-table-column :label="t('notice.title')" min-width="220" show-overflow-tooltip>
            <template #default="{ row }">
              <el-icon v-if="row.pinned" class="pinned-icon"><Top /></el-icon>
              <el-button link type="primary" @click="openDetail(row)">{{ row.title }}</el-button>
            </template>
          </el-table-column>
          <el-table-column :label="t('notice.category')" width="105" align="center">
            <template #default="{ row }">
              <el-tag :type="categoryTagType(row.category)" size="small" effect="plain">
                {{ categoryLabel(row.category) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column :label="t('notice.priority')" width="90" align="center">
            <template #default="{ row }">
              <el-tag :type="priorityTagType(row.priority)" size="small" effect="plain">
                {{ priorityLabel(row.priority) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column :label="t('common.status')" width="100" align="center">
            <template #default="{ row }">
              <el-tag :type="statusTagType(row.status)" size="small">{{ statusLabel(row.status) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column :label="t('notice.scope')" width="130">
            <template #default="{ row }">
              <div>{{ scopeLabel(row.scopeType) }}</div>
              <div v-if="row.scopeType !== 'ALL'" class="cell-sub">{{ t('notice.targetCount', { count: row.targetCount ?? 0 }) }}</div>
            </template>
          </el-table-column>
          <el-table-column :label="t('notice.channels')" width="150">
            <template #default="{ row }">
              <el-tag v-for="c in row.channels" :key="c" size="small" effect="plain" class="channel-tag">
                {{ channelLabel(c) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column :label="t('notice.effectivePeriod')" min-width="180">
            <template #default="{ row }">
              <div>{{ formatDateTime(row.effectiveStart) }}</div>
              <div class="cell-sub">~ {{ formatDateTime(row.effectiveEnd) }}</div>
            </template>
          </el-table-column>
          <el-table-column :label="t('notice.publishTime')" width="160">
            <template #default="{ row }">{{ formatDateTime(row.publishTime) }}</template>
          </el-table-column>
          <el-table-column :label="t('notice.publisher')" width="100" show-overflow-tooltip>
            <template #default="{ row }">{{ row.publisherName || t('common.none') }}</template>
          </el-table-column>
          <el-table-column :label="t('common.action')" width="260" fixed="right" align="center">
            <template #default="{ row }">
              <el-button link type="primary" :icon="'View'" @click="openDetail(row)">{{ t('notice.detail') }}</el-button>
              <el-button
                v-if="canUpdate && row.status === 'DRAFT'"
                link
                type="primary"
                :icon="'Edit'"
                @click="handleEdit(row)"
              >
                {{ t('common.edit') }}
              </el-button>
              <el-button
                v-if="canPublish && (row.status === 'DRAFT' || row.status === 'SCHEDULED')"
                link
                type="success"
                :icon="'Promotion'"
                @click="handlePublish(row)"
              >
                {{ t('notice.publish') }}
              </el-button>
              <el-button
                v-if="canRevoke && (row.status === 'PUBLISHED' || row.status === 'SCHEDULED')"
                link
                type="warning"
                :icon="'CircleClose'"
                @click="handleRevoke(row)"
              >
                {{ t('notice.revoke') }}
              </el-button>
              <el-button
                v-if="canRetry && row.status === 'PUBLISHED'"
                link
                type="primary"
                :icon="'RefreshLeft'"
                @click="handleRetryPush(row)"
              >
                {{ t('notice.retryPush') }}
              </el-button>
              <el-button
                v-if="canRemove"
                link
                type="danger"
                :icon="'Delete'"
                @click="handleRemove(row)"
              >
                {{ t('common.delete') }}
              </el-button>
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

    <el-dialog
      v-model="dialogVisible"
      :title="editingId ? t('notice.editTitle') : t('notice.createTitle')"
      width="660px"
      destroy-on-close
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="104px">
        <el-form-item :label="t('notice.title')" prop="title">
          <el-input v-model="form.title" :placeholder="t('notice.titlePlaceholder')" maxlength="128" show-word-limit />
        </el-form-item>
        <el-form-item :label="t('notice.category')" prop="category">
          <el-select v-model="form.category" style="width: 100%">
            <el-option v-for="c in CATEGORIES" :key="c" :label="categoryLabel(c)" :value="c" />
          </el-select>
        </el-form-item>
        <el-form-item :label="t('notice.priority')" prop="priority">
          <el-select v-model="form.priority" style="width: 100%">
            <el-option v-for="p in PRIORITIES" :key="p" :label="priorityLabel(p)" :value="p" />
          </el-select>
        </el-form-item>
        <el-form-item :label="t('notice.scope')" prop="scopeType">
          <el-select v-model="form.scopeType" style="width: 100%" @change="handleScopeChange">
            <el-option v-for="s in SCOPE_TYPES" :key="s" :label="scopeLabel(s)" :value="s" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="form.scopeType !== 'ALL'" :label="t('notice.scopeTargets')" prop="scopeTargets">
          <el-select
            v-model="form.scopeTargets"
            multiple
            filterable
            :loading="targetLoading"
            :placeholder="t('notice.scopeTargetsPlaceholder')"
            style="width: 100%"
          >
            <el-option v-for="opt in targetOptions" :key="String(opt.value)" :label="opt.label" :value="opt.value" />
          </el-select>
        </el-form-item>
        <el-form-item :label="t('notice.channels')" prop="channels">
          <el-checkbox-group v-model="form.channels">
            <el-checkbox v-for="c in CHANNELS" :key="c" :value="c">{{ channelLabel(c) }}</el-checkbox>
          </el-checkbox-group>
        </el-form-item>
        <el-form-item :label="t('notice.pinned')">
          <el-switch v-model="form.pinned" :active-value="1" :inactive-value="0" />
        </el-form-item>
        <el-form-item :label="t('notice.effectiveStart')" prop="effectiveStart">
          <el-date-picker
            v-model="form.effectiveStart"
            type="datetime"
            value-format="x"
            :placeholder="t('notice.effectiveStartPlaceholder')"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item :label="t('notice.effectiveEnd')" prop="effectiveEnd">
          <el-date-picker
            v-model="form.effectiveEnd"
            type="datetime"
            value-format="x"
            :placeholder="t('notice.effectiveEndPlaceholder')"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item :label="t('notice.content')" prop="content">
          <el-input
            v-model="form.content"
            type="textarea"
            :rows="6"
            :placeholder="t('notice.contentPlaceholder')"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">{{ t('common.cancel') }}</el-button>
        <el-button type="primary" :loading="dialogLoading" @click="submitForm">{{ t('common.save') }}</el-button>
      </template>
    </el-dialog>

    <el-drawer v-model="detailVisible" :title="t('notice.detailTitle')" size="620px">
      <div v-loading="detailLoading">
        <template v-if="detail">
          <h3 class="detail-title">
            <el-icon v-if="detail.pinned" class="pinned-icon"><Top /></el-icon>
            {{ detail.title }}
          </h3>
          <div class="detail-tags">
            <el-tag :type="categoryTagType(detail.category)" size="small" effect="plain">{{ categoryLabel(detail.category) }}</el-tag>
            <el-tag :type="priorityTagType(detail.priority)" size="small" effect="plain">{{ priorityLabel(detail.priority) }}</el-tag>
            <el-tag :type="statusTagType(detail.status)" size="small">{{ statusLabel(detail.status) }}</el-tag>
            <el-tag v-for="c in detail.channels" :key="c" size="small" effect="plain">{{ channelLabel(c) }}</el-tag>
          </div>
          <el-descriptions :column="2" border class="detail-desc">
            <el-descriptions-item :label="t('notice.scope')">{{ scopeLabel(detail.scopeType) }}</el-descriptions-item>
            <el-descriptions-item :label="t('notice.targetCount', { count: detail.targetCount ?? 0 })">
              {{ detail.targetCount ?? 0 }}
            </el-descriptions-item>
            <el-descriptions-item :label="t('notice.effectiveStart')">{{ formatDateTime(detail.effectiveStart) }}</el-descriptions-item>
            <el-descriptions-item :label="t('notice.effectiveEnd')">{{ formatDateTime(detail.effectiveEnd) }}</el-descriptions-item>
            <el-descriptions-item :label="t('notice.publishTime')">{{ formatDateTime(detail.publishTime) }}</el-descriptions-item>
            <el-descriptions-item :label="t('notice.publisher')">{{ detail.publisherName || t('common.none') }}</el-descriptions-item>
          </el-descriptions>

          <div class="section-title">{{ t('notice.content') }}</div>
          <div class="content-box">{{ detail.content }}</div>

          <template v-if="stats">
            <div class="section-title">{{ t('notice.statsTitle') }}</div>
            <div class="stats-grid">
              <div class="stat-card">
                <div class="stat-value">{{ stats.targetCount }}</div>
                <div class="stat-label">{{ t('notice.statTarget') }}</div>
              </div>
              <div class="stat-card">
                <div class="stat-value stat-success">{{ stats.readCount }}</div>
                <div class="stat-label">{{ t('notice.statRead') }}</div>
              </div>
              <div class="stat-card">
                <div class="stat-value stat-warning">{{ stats.unreadCount }}</div>
                <div class="stat-label">{{ t('notice.statUnread') }}</div>
              </div>
              <div class="stat-card">
                <div class="stat-value stat-success">{{ stats.pushSuccessCount }}</div>
                <div class="stat-label">{{ t('notice.statPushSuccess') }}</div>
              </div>
              <div class="stat-card">
                <div class="stat-value stat-danger">{{ stats.pushFailedCount + stats.pushExhaustedCount }}</div>
                <div class="stat-label">{{ t('notice.statPushFailed') }}</div>
              </div>
              <div class="stat-card">
                <div class="stat-value">{{ stats.pushSkippedCount }}</div>
                <div class="stat-label">{{ t('notice.statPushSkipped') }}</div>
              </div>
            </div>
            <el-button
              v-if="canRetry"
              type="primary"
              plain
              :icon="'RefreshLeft'"
              class="stats-retry"
              @click="handleRetryPush(detail)"
            >
              {{ t('notice.retryPush') }}
            </el-button>
          </template>
        </template>
      </div>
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

.pinned-icon {
  color: #f59e0b;
  vertical-align: -2px;
  margin-right: 4px;
}

.cell-sub {
  font-size: 12px;
  color: var(--app-muted);
}

.channel-tag + .channel-tag {
  margin-left: 4px;
}

.detail-title {
  margin: 0 0 10px;
  font-size: 17px;
  line-height: 1.5;
}

.detail-tags {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 16px;
}

.detail-desc {
  margin-bottom: 18px;
}

.section-title {
  font-size: 14px;
  font-weight: 600;
  margin: 0 0 10px;
}

.content-box {
  padding: 12px 14px;
  background: #f8fafc;
  border: 1px solid var(--app-border);
  border-radius: 8px;
  font-size: 13px;
  line-height: 1.75;
  white-space: pre-wrap;
  word-break: break-word;
  margin-bottom: 20px;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
}

.stat-card {
  padding: 12px;
  border: 1px solid var(--app-border);
  border-radius: 8px;
  text-align: center;
}

.stat-value {
  font-size: 20px;
  font-weight: 600;
  color: var(--app-text);
}

.stat-success {
  color: #16a34a;
}

.stat-warning {
  color: #d97706;
}

.stat-danger {
  color: #dc2626;
}

.stat-label {
  margin-top: 4px;
  font-size: 12px;
  color: var(--app-muted);
}

.stats-retry {
  margin-top: 14px;
}

@media (max-width: 767px) {
  .list-card {
    padding: 14px 12px 4px;
  }

  .stats-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>
