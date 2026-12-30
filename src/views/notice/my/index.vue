<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import {
  noticeApi,
  type NoticeCategory,
  type NoticeChannel,
  type NoticeMyItemDTO,
  type NoticeMyQueryVO,
} from '@/api'
import Pagination from '@/components/Pagination.vue'
import { useNoticeStore } from '@/stores/notice'
import { formatDateTime } from '@/utils/format'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const noticeStore = useNoticeStore()

const CATEGORIES: NoticeCategory[] = ['SYSTEM', 'BUSINESS', 'MAINTENANCE', 'SECURITY', 'ACTIVITY']

const loading = ref(false)
const list = ref<NoticeMyItemDTO[]>([])
const total = ref(0)
const loadError = ref('')
const markingAll = ref(false)

const query = reactive({
  keyword: '',
  category: '' as NoticeCategory | '',
  readStatus: '' as number | '',
  history: false,
  page: 1,
  size: 10,
})

const detailVisible = ref(false)
const current = ref<NoticeMyItemDTO | null>(null)

function categoryLabel(code?: string) {
  return code ? t(`notice.categoryLabels.${code}`) : t('common.none')
}
function priorityLabel(code?: number) {
  return code ? t(`notice.priorityLabels.${code}`) : t('common.none')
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

function buildParams(): NoticeMyQueryVO {
  return {
    page: query.page,
    size: query.size,
    keyword: query.keyword.trim() || undefined,
    category: query.category || undefined,
    readStatus: query.readStatus === '' ? undefined : query.readStatus,
    history: query.history,
  }
}

async function loadList() {
  loading.value = true
  loadError.value = ''
  try {
    const res = await noticeApi.myList(buildParams())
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
  query.readStatus = ''
  query.history = false
  query.page = 1
  void loadList()
}

async function openDetail(item: NoticeMyItemDTO) {
  detailVisible.value = true
  current.value = item
  if (item.readStatus === 0) {
    try {
      await noticeApi.markRead(item.announcementId)
      item.readStatus = 1
      void noticeStore.refreshAll()
    } catch {
      // 请求拦截器已统一提示错误
    }
  }
}

async function handleMarkAllRead() {
  markingAll.value = true
  try {
    const count = await noticeStore.markAllRead()
    ElMessage.success(t('notice.markAllReadSuccess', { count }))
    void loadList()
  } catch {
    // 请求拦截器已统一提示错误
  } finally {
    markingAll.value = false
  }
}

function openFromQuery() {
  const targetId = route.query.announcementId
  if (!targetId) return
  const found = list.value.find((item) => String(item.announcementId) === String(targetId))
  if (found) void openDetail(found)
  void router.replace({ path: '/notice/my', query: {} })
}

onMounted(async () => {
  await loadList()
  openFromQuery()
})
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">{{ t('notice.myTitle') }}</h1>
        <p class="page-desc">{{ t('notice.myDesc') }}</p>
      </div>
      <div class="header-actions">
        <el-button :icon="'Setting'" @click="router.push('/notice/subscription')">
          {{ t('notice.subscriptionTitle') }}
        </el-button>
        <el-button
          :icon="'Check'"
          :loading="markingAll"
          :disabled="noticeStore.unreadCount === 0"
          @click="handleMarkAllRead"
        >
          {{ t('notice.markAllRead') }}
        </el-button>
      </div>
    </div>

    <div class="page-card list-card">
      <div class="toolbar">
        <el-input
          v-model="query.keyword"
          :placeholder="t('notice.mySearchPlaceholder')"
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
        <el-select v-model="query.readStatus" :placeholder="t('notice.allReadStatus')" clearable style="width: 120px">
          <el-option :label="t('notice.unread')" :value="0" />
          <el-option :label="t('notice.read')" :value="1" />
        </el-select>
        <el-switch v-model="query.history" :active-text="t('notice.includeHistory')" @change="handleSearch" />
        <el-button type="primary" :icon="'Search'" @click="handleSearch">{{ t('common.search') }}</el-button>
        <el-button :icon="'Refresh'" @click="handleReset">{{ t('common.reset') }}</el-button>
      </div>

      <el-alert v-if="loadError" :title="loadError" type="error" show-icon class="load-error">
        <template #default>
          <span>{{ loadError }}</span>
          <el-button link type="danger" @click="loadList">{{ t('common.retry') }}</el-button>
        </template>
      </el-alert>

      <div v-loading="loading" class="notice-list">
        <div
          v-for="item in list"
          :key="item.receiptId"
          class="notice-card"
          :class="{ 'is-unread': item.readStatus === 0 }"
          @click="openDetail(item)"
        >
          <div class="notice-card-main">
            <div class="notice-card-head">
              <span v-if="item.readStatus === 0" class="notice-unread-dot" />
              <el-icon v-if="item.pinned" class="pinned-icon"><Top /></el-icon>
              <span class="notice-card-title">{{ item.title }}</span>
              <el-tag v-if="item.readStatus === 0" type="primary" size="small" effect="plain">
                {{ t('notice.unread') }}
              </el-tag>
            </div>
            <div class="notice-card-tags">
              <el-tag :type="categoryTagType(item.category)" size="small" effect="plain">
                {{ categoryLabel(item.category) }}
              </el-tag>
              <el-tag :type="priorityTagType(item.priority)" size="small" effect="plain">
                {{ priorityLabel(item.priority) }}
              </el-tag>
              <el-tag v-for="c in item.channels" :key="c" size="small" effect="plain">
                {{ channelLabel(c) }}
              </el-tag>
            </div>
            <div class="notice-card-preview">{{ item.content }}</div>
          </div>
          <div class="notice-card-meta">
            <span>{{ formatDateTime(item.publishTime) }}</span>
            <el-button link type="primary" size="small" @click.stop="openDetail(item)">
              {{ t('notice.detail') }}
            </el-button>
          </div>
        </div>
        <el-empty v-if="!loading && !list.length" :description="t('notice.emptyMyList')" />
      </div>

      <Pagination
        v-model:page="query.page"
        v-model:size="query.size"
        :total="total"
        @update:page="loadList"
        @update:size="handleSearch"
      />
    </div>

    <el-drawer v-model="detailVisible" :title="t('notice.detailTitle')" size="560px">
      <template v-if="current">
        <h3 class="detail-title">
          <el-icon v-if="current.pinned" class="pinned-icon"><Top /></el-icon>
          {{ current.title }}
        </h3>
        <div class="detail-tags">
          <el-tag :type="categoryTagType(current.category)" size="small" effect="plain">
            {{ categoryLabel(current.category) }}
          </el-tag>
          <el-tag :type="priorityTagType(current.priority)" size="small" effect="plain">
            {{ priorityLabel(current.priority) }}
          </el-tag>
          <el-tag v-for="c in current.channels" :key="c" size="small" effect="plain">
            {{ channelLabel(c) }}
          </el-tag>
        </div>
        <el-descriptions :column="1" border class="detail-desc">
          <el-descriptions-item :label="t('notice.publishTime')">{{ formatDateTime(current.publishTime) }}</el-descriptions-item>
          <el-descriptions-item :label="t('notice.effectivePeriod')">
            {{ formatDateTime(current.effectiveStart) }} ~ {{ formatDateTime(current.effectiveEnd) }}
          </el-descriptions-item>
          <el-descriptions-item :label="t('notice.readTime')">{{ formatDateTime(current.readTime) }}</el-descriptions-item>
        </el-descriptions>
        <div class="content-box">{{ current.content }}</div>
      </template>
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

.notice-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 220px;
}

.notice-card {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 10px;
  padding: 14px 16px;
  border: 1px solid var(--app-border);
  border-radius: 8px;
  cursor: pointer;
  transition: border-color 0.15s, box-shadow 0.15s;
}

.notice-card:hover {
  border-color: var(--el-color-primary-light-5);
  box-shadow: 0 2px 10px rgba(59, 110, 246, 0.08);
}

.notice-card.is-unread {
  background: #f5f8ff;
  border-color: #d6e4ff;
}

.notice-card-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.notice-unread-dot {
  flex: 0 0 8px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--el-color-primary);
}

.pinned-icon {
  color: #f59e0b;
}

.notice-card-title {
  font-size: 14px;
  font-weight: 500;
  color: var(--app-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.notice-card.is-unread .notice-card-title {
  font-weight: 600;
}

.notice-card-tags {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 8px;
}

.notice-card-preview {
  margin-top: 8px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--app-muted);
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.notice-card-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: var(--app-muted);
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
  margin-bottom: 16px;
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
}

@media (max-width: 767px) {
  .list-card {
    padding: 14px 12px 4px;
  }
}
</style>
