<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import { noticeApi, type NoticeSubscriptionDTO } from '@/api'

const { t } = useI18n()

const loading = ref(false)
const saving = ref(false)
const rows = ref<NoticeSubscriptionDTO[]>([])

function categoryLabel(category: string) {
  return category === '*' ? t('notice.globalDefault') : t(`notice.category.${category}`)
}

async function loadSubscriptions() {
  loading.value = true
  try {
    rows.value = (await noticeApi.subscriptions()) ?? []
  } catch {
    // 请求拦截器已统一提示错误
  } finally {
    loading.value = false
  }
}

async function handleSave() {
  saving.value = true
  try {
    await noticeApi.saveSubscriptions(rows.value.map((r) => ({
      category: r.category,
      enabled: r.enabled,
      inApp: r.inApp,
      email: r.email,
      sms: r.sms,
    })))
    ElMessage.success(t('notice.subscriptionSuccess'))
    await loadSubscriptions()
  } catch {
    // 请求拦截器已统一提示错误
  } finally {
    saving.value = false
  }
}

onMounted(loadSubscriptions)
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">{{ t('notice.subscriptionTitle') }}</h1>
        <p class="page-desc">{{ t('notice.subscriptionDesc') }}</p>
      </div>
      <div class="header-actions">
        <el-button :icon="'Refresh'" :loading="loading" @click="loadSubscriptions">{{ t('common.refresh') }}</el-button>
        <el-button type="primary" :icon="'Check'" :loading="saving" @click="handleSave">
          {{ t('common.save') }}
        </el-button>
      </div>
    </div>

    <div class="page-card list-card">
      <el-alert :title="t('notice.subscriptionHint')" type="info" show-icon :closable="false" class="hint-alert" />
      <div class="table-wrap">
        <el-table v-loading="loading" :data="rows" row-key="category" :empty-text="t('notice.emptySubscription')">
          <el-table-column :label="t('notice.subscriptionCategory')" min-width="180">
            <template #default="{ row }">
              <span>{{ categoryLabel(row.category) }}</span>
              <el-tag v-if="row.source === 'DEFAULT'" size="small" effect="plain" class="source-tag">
                {{ t('notice.sourceDefault') }}
              </el-tag>
              <el-tag v-else size="small" type="success" effect="plain" class="source-tag">
                {{ t('notice.sourceCustom') }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column :label="t('notice.subscriptionEnabled')" width="130" align="center">
            <template #default="{ row }">
              <el-switch v-model="row.enabled" />
            </template>
          </el-table-column>
          <el-table-column :label="t('notice.channelLabels.IN_APP')" width="130" align="center">
            <template #default="{ row }">
              <el-switch v-model="row.inApp" :disabled="!row.enabled" />
            </template>
          </el-table-column>
          <el-table-column :label="t('notice.channelLabels.EMAIL')" width="130" align="center">
            <template #default="{ row }">
              <el-switch v-model="row.email" :disabled="!row.enabled" />
            </template>
          </el-table-column>
          <el-table-column :label="t('notice.channelLabels.SMS')" width="130" align="center">
            <template #default="{ row }">
              <el-switch v-model="row.sms" :disabled="!row.enabled" />
            </template>
          </el-table-column>
        </el-table>
      </div>
    </div>
  </div>
</template>

<style scoped>
.list-card {
  padding: 18px 18px 20px;
}

.hint-alert {
  margin-bottom: 16px;
}

.source-tag {
  margin-left: 8px;
}

@media (max-width: 767px) {
  .list-card {
    padding: 14px 12px 16px;
  }
}
</style>
