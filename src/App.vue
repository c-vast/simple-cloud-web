<script setup lang="ts">
import { computed, watchEffect } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { elementLocales, type AppLocale } from '@/locales'
import type { AppRouteMeta } from '@/router'

const { locale, t } = useI18n()
const route = useRoute()
const elementLocale = computed(() => elementLocales[locale.value as AppLocale])

watchEffect(() => {
  document.documentElement.lang = locale.value
  const title = (route.meta as AppRouteMeta).title
  document.title = title ? `${t(title)} · ${t('common.appName')}` : t('common.documentTitle')
})
</script>

<template>
  <el-config-provider :locale="elementLocale">
    <router-view />
  </el-config-provider>
</template>
