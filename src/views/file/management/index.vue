<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage, ElMessageBox } from 'element-plus'
import { fileApi, type FileInfoDTO } from '@/api'
import Pagination from '@/components/Pagination.vue'
import { useUserStore } from '@/stores/user'
import { formatDateTime } from '@/utils/format'
import {
  DownloadTask,
  UploadTask,
  formatFileSize,
  type DownloadProgress,
  type TransferStatus,
  type UploadProgress,
} from '@/utils/fileTransfer'

const { t } = useI18n()
const userStore = useUserStore()

const canUpload = computed(() => userStore.hasPermission('file:file:upload'))
const canDownload = computed(() => userStore.hasPermission('file:file:download'))
const canRemove = computed(() => userStore.hasPermission('file:file:remove'))

const loading = ref(false)
const list = ref<FileInfoDTO[]>([])
const total = ref(0)
const loadError = ref('')
const query = reactive({ keyword: '', page: 1, size: 10 })

interface UploadTaskItem {
  key: string
  name: string
  size: number
  progress: UploadProgress
  task: UploadTask
}

interface DownloadTaskItem {
  key: string
  name: string
  size: number
  progress: DownloadProgress
  task: DownloadTask
}

const uploadTasks = ref<UploadTaskItem[]>([])
const downloadTasks = ref<DownloadTaskItem[]>([])
const directInputRef = ref<HTMLInputElement>()
const chunkedInputRef = ref<HTMLInputElement>()

let taskSeq = 0
function nextKey(): string {
  taskSeq += 1
  return `${Date.now()}-${taskSeq}`
}

async function loadList() {
  loading.value = true
  loadError.value = ''
  try {
    const result = await fileApi.list({
      keyword: query.keyword?.trim() || undefined,
      page: query.page,
      size: query.size,
    })
    list.value = result.records || []
    total.value = result.total || 0
  } catch {
    loadError.value = t('file.loadFailed')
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
  query.page = 1
  void loadList()
}

function triggerUpload(forceChunked: boolean) {
  const input = forceChunked ? chunkedInputRef.value : directInputRef.value
  input?.click()
}

function handleFileChange(event: Event, forceChunked: boolean) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files || [])
  input.value = ''
  files.forEach((file) => startUpload(file, forceChunked))
}

function startUpload(file: File, forceChunked: boolean) {
  const key = nextKey()
  // 必须通过列表中的响应式代理更新进度，直接写闭包里的原始对象不会触发视图刷新
  const updateProgress = (progress: UploadProgress) => {
    const target = uploadTasks.value.find((item) => item.key === key)
    if (target) target.progress = progress
  }
  const task = new UploadTask({
    file,
    forceChunked,
    onProgress: updateProgress,
    onResumed: (count) => {
      ElMessage.info(t('file.resumedSession', { count }))
    },
    onSuccess: () => {
      ElMessage.success(t('file.uploadSuccess', { name: file.name }))
      void loadList()
    },
    onError: (message) => ElMessage.error(message),
  })
  uploadTasks.value.unshift({
    key,
    name: file.name,
    size: file.size,
    progress: {
      status: 'uploading',
      uploadedBytes: 0,
      totalBytes: file.size,
      percent: 0,
      uploadedParts: 0,
      partCount: 0,
      mode: forceChunked ? 'chunked' : 'direct',
    },
    task,
  })
  void task.start()
}

function startDownload(row: FileInfoDTO) {
  const key = nextKey()
  const updateProgress = (progress: DownloadProgress) => {
    const target = downloadTasks.value.find((item) => item.key === key)
    if (target) target.progress = progress
  }
  const task = new DownloadTask({
    fileId: row.id,
    fileName: row.originalName,
    fileSize: row.fileSize,
    contentType: row.contentType,
    onProgress: updateProgress,
    onError: (message) => ElMessage.error(message),
  })
  downloadTasks.value.unshift({
    key,
    name: row.originalName,
    size: row.fileSize,
    progress: {
      status: 'downloading',
      downloadedBytes: 0,
      totalBytes: row.fileSize,
      percent: 0,
    },
    task,
  })
  void task.start()
}

async function copyText(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // 剪贴板 API 不可用时回退至 execCommand
    }
  }
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  try {
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    textarea.remove()
  }
}

async function copyPresignUrl(row: FileInfoDTO) {
  let url: unknown
  try {
    url = await fileApi.presignUrl(row.id)
  } catch {
    // 请求拦截器已统一提示错误
    return
  }
  if (typeof url !== 'string' || !url.trim()) {
    ElMessage.error(t('file.presignEmpty'))
    return
  }
  if (await copyText(url)) {
    ElMessage.success(t('file.presignCopied'))
  } else {
    await ElMessageBox.alert(url, t('file.presign'), {
      confirmButtonText: t('common.close'),
    })
  }
}

async function handleRemove(row: FileInfoDTO) {
  try {
    await ElMessageBox.confirm(
      t('file.deleteConfirm', { name: row.originalName }),
      t('file.deleteTitle'),
      {
        confirmButtonText: t('common.confirm'),
        cancelButtonText: t('common.cancel'),
        type: 'warning',
      },
    )
  } catch {
    return
  }
  try {
    await fileApi.remove(row.id)
    ElMessage.success(t('file.deleteSuccess'))
    void loadList()
  } catch {
    // 请求拦截器已统一提示错误
  }
}

function statusLabel(status: TransferStatus): string {
  switch (status) {
    case 'uploading':
    case 'downloading': return t('file.statusUploading')
    case 'paused': return t('file.statusPaused')
    case 'completed': return t('file.statusCompleted')
    case 'failed': return t('file.statusFailed')
    default: return t('file.statusCanceled')
  }
}

function statusTagType(status: TransferStatus): 'primary' | 'warning' | 'success' | 'danger' | 'info' {
  switch (status) {
    case 'uploading':
    case 'downloading': return 'primary'
    case 'paused': return 'warning'
    case 'completed': return 'success'
    case 'failed': return 'danger'
    default: return 'info'
  }
}

function progressBarStatus(status: TransferStatus): 'success' | 'exception' | 'warning' | undefined {
  if (status === 'completed') return 'success'
  if (status === 'failed') return 'exception'
  if (status === 'paused') return 'warning'
  return undefined
}

function isActive(status: TransferStatus): boolean {
  return status === 'uploading' || status === 'downloading' || status === 'paused' || status === 'failed'
}

function handlePageChange() {
  void loadList()
}

const hasFinishedTasks = computed(() =>
  [...uploadTasks.value, ...downloadTasks.value].some((item) => !isActive(item.progress.status)),
)

function clearFinishedTasks() {
  uploadTasks.value = uploadTasks.value.filter((item) => isActive(item.progress.status))
  downloadTasks.value = downloadTasks.value.filter((item) => isActive(item.progress.status))
}

onMounted(loadList)
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">{{ t('file.title') }}</h1>
        <p class="page-desc">{{ t('file.desc') }}</p>
      </div>
      <div class="header-actions">
        <el-button
          v-if="canUpload"
          type="primary"
          :icon="'Upload'"
          @click="triggerUpload(false)"
        >
          {{ t('file.upload') }}
        </el-button>
        <el-button
          v-if="canUpload"
          :icon="'UploadFilled'"
          @click="triggerUpload(true)"
        >
          {{ t('file.uploadChunked') }}
        </el-button>
      </div>
    </div>

    <input
      ref="directInputRef"
      type="file"
      multiple
      class="hidden-file-input"
      @change="handleFileChange($event, false)"
    >
    <input
      ref="chunkedInputRef"
      type="file"
      multiple
      class="hidden-file-input"
      @change="handleFileChange($event, true)"
    >

    <div v-if="uploadTasks.length || downloadTasks.length" class="page-card tasks-card">
      <div class="tasks-header">
        <div class="tasks-title">
          <el-icon><Transfer /></el-icon>
          <span>{{ t('file.tasksTitle') }}</span>
        </div>
        <el-button v-if="hasFinishedTasks" link type="primary" @click="clearFinishedTasks">
          {{ t('file.tasksClear') }}
        </el-button>
      </div>

      <div v-if="uploadTasks.length" class="task-group">
        <div v-for="item in uploadTasks" :key="item.key" class="task-row">
          <div class="task-info">
            <div class="task-name" :title="item.name">
              <el-icon><Document /></el-icon>
              <span>{{ item.name }}</span>
              <el-tag size="small" effect="plain">
                {{ item.progress.mode === 'chunked' ? t('file.chunkedMode') : t('file.directMode') }}
              </el-tag>
              <el-tag :type="statusTagType(item.progress.status)" size="small">
                {{ statusLabel(item.progress.status) }}
              </el-tag>
            </div>
            <div class="task-meta">
              <span>{{ formatFileSize(item.progress.uploadedBytes) }} / {{ formatFileSize(item.size) }}</span>
              <span v-if="item.progress.mode === 'chunked' && item.progress.partCount">
                {{ t('file.partProgress', { uploaded: item.progress.uploadedParts, total: item.progress.partCount }) }}
              </span>
              <span v-if="item.progress.message" class="task-message">{{ item.progress.message }}</span>
            </div>
          </div>
          <el-progress
            :percentage="item.progress.percent"
            :status="progressBarStatus(item.progress.status)"
            class="task-progress"
          />
          <div class="task-actions">
            <el-button
              v-if="item.progress.status === 'uploading'"
              link
              type="warning"
              @click="item.task.pause()"
            >
              {{ t('file.pause') }}
            </el-button>
            <el-button
              v-if="item.progress.status === 'paused'"
              link
              type="primary"
              @click="item.task.resume()"
            >
              {{ t('file.resume') }}
            </el-button>
            <el-button
              v-if="item.progress.status === 'failed'"
              link
              type="primary"
              @click="item.task.start()"
            >
              {{ t('file.retry') }}
            </el-button>
            <el-button
              v-if="isActive(item.progress.status)"
              link
              type="danger"
              @click="item.task.cancel()"
            >
              {{ t('file.cancel') }}
            </el-button>
          </div>
        </div>
      </div>

      <div v-if="downloadTasks.length" class="task-group">
        <div v-for="item in downloadTasks" :key="item.key" class="task-row">
          <div class="task-info">
            <div class="task-name" :title="item.name">
              <el-icon><Download /></el-icon>
              <span>{{ item.name }}</span>
              <el-tag size="small" effect="plain">Range</el-tag>
              <el-tag :type="statusTagType(item.progress.status)" size="small">
                {{ statusLabel(item.progress.status) }}
              </el-tag>
            </div>
            <div class="task-meta">
              <span>{{ formatFileSize(item.progress.downloadedBytes) }} / {{ formatFileSize(item.progress.totalBytes || item.size) }}</span>
              <span v-if="item.progress.message" class="task-message">{{ item.progress.message }}</span>
            </div>
          </div>
          <el-progress
            :percentage="item.progress.percent"
            :status="progressBarStatus(item.progress.status)"
            class="task-progress"
          />
          <div class="task-actions">
            <el-button
              v-if="item.progress.status === 'downloading'"
              link
              type="warning"
              @click="item.task.pause()"
            >
              {{ t('file.pause') }}
            </el-button>
            <el-button
              v-if="item.progress.status === 'paused'"
              link
              type="primary"
              @click="item.task.resume()"
            >
              {{ t('file.resume') }}
            </el-button>
            <el-button
              v-if="item.progress.status === 'failed'"
              link
              type="primary"
              @click="item.task.start()"
            >
              {{ t('file.retry') }}
            </el-button>
            <el-button
              v-if="isActive(item.progress.status)"
              link
              type="danger"
              @click="item.task.cancel()"
            >
              {{ t('file.cancel') }}
            </el-button>
          </div>
        </div>
      </div>
    </div>

    <div class="page-card list-card">
      <div class="toolbar">
        <el-input
          v-model="query.keyword"
          :placeholder="t('file.searchPlaceholder')"
          clearable
          style="width: 240px"
          @keyup.enter="handleSearch"
          @clear="handleSearch"
        >
          <template #prefix><el-icon><Search /></el-icon></template>
        </el-input>
        <el-button type="primary" :icon="'Search'" @click="handleSearch">{{ t('common.search') }}</el-button>
        <el-button :icon="'Refresh'" @click="handleReset">{{ t('common.reset') }}</el-button>
        <span class="toolbar-hint">{{ t('file.selectFilesHint') }}</span>
      </div>

      <el-alert v-if="loadError" :title="loadError" type="error" show-icon class="load-error">
        <template #default>
          <span>{{ loadError }}</span>
          <el-button link type="danger" @click="loadList">{{ t('common.retry') }}</el-button>
        </template>
      </el-alert>

      <div class="table-wrap">
        <el-table v-loading="loading" :data="list" stripe row-key="id" :empty-text="t('file.emptyList')">
          <el-table-column :label="t('file.fileName')" min-width="240" show-overflow-tooltip>
            <template #default="{ row }">
              <el-icon class="file-icon"><Document /></el-icon>
              <span>{{ row.originalName }}</span>
            </template>
          </el-table-column>
          <el-table-column :label="t('file.fileSize')" width="120" align="right">
            <template #default="{ row }">{{ formatFileSize(row.fileSize) }}</template>
          </el-table-column>
          <el-table-column :label="t('file.contentType')" width="170" show-overflow-tooltip>
            <template #default="{ row }">{{ row.contentType || t('common.none') }}</template>
          </el-table-column>
          <el-table-column :label="t('file.uploader')" width="110" show-overflow-tooltip>
            <template #default="{ row }">{{ row.uploaderName || t('common.none') }}</template>
          </el-table-column>
          <el-table-column :label="t('file.createTime')" width="170">
            <template #default="{ row }">{{ formatDateTime(row.createTime) }}</template>
          </el-table-column>
          <el-table-column :label="t('common.action')" width="220" fixed="right" align="center">
            <template #default="{ row }">
              <el-button
                v-if="canDownload"
                link
                type="primary"
                :icon="'Download'"
                @click="startDownload(row)"
              >
                {{ t('file.download') }}
              </el-button>
              <el-button
                v-if="canDownload"
                link
                type="primary"
                :icon="'Link'"
                @click="copyPresignUrl(row)"
              >
                {{ t('file.presign') }}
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

      <Pagination v-model:page="query.page" v-model:size="query.size" :total="total" @update:page="handlePageChange" @update:size="handlePageChange" />
    </div>
  </div>
</template>

<style scoped>
.header-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.hidden-file-input {
  display: none;
}

.tasks-card {
  padding: 16px 18px 8px;
  margin-bottom: 16px;
}

.tasks-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.tasks-title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 600;
  color: var(--app-text);
}

.task-group + .task-group {
  border-top: 1px solid var(--app-border);
  margin-top: 10px;
  padding-top: 10px;
}

.task-row {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 8px 0;
  flex-wrap: wrap;
}

.task-info {
  flex: 1 1 260px;
  min-width: 0;
}

.task-name {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 500;
  color: var(--app-text);
}

.task-name > span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 320px;
}

.task-meta {
  display: flex;
  gap: 12px;
  margin-top: 4px;
  font-size: 12px;
  color: var(--app-muted);
}

.task-message {
  color: var(--el-color-danger);
}

.task-progress {
  flex: 0 1 220px;
  min-width: 140px;
}

.task-actions {
  display: flex;
  gap: 4px;
  flex-shrink: 0;
}

.toolbar-hint {
  font-size: 12px;
  color: var(--app-muted);
}

.file-icon {
  margin-right: 6px;
  color: var(--el-color-primary);
  vertical-align: -2px;
}
</style>
