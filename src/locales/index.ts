import type { App } from 'vue'
import { createI18n, type Locale } from 'vue-i18n'
import { provideGlobalConfig } from 'element-plus'
import elementZhCn from 'element-plus/es/locale/lang/zh-cn'
import elementEnUs from 'element-plus/es/locale/lang/en'
import zhCN from './zh-CN'
import enUS from './en-US'

export type AppLocale = 'zh-CN' | 'en-US'

export const LOCALE_STORAGE_KEY = 'simple-cloud-locale'

export const elementLocales = {
  'zh-CN': elementZhCn,
  'en-US': elementEnUs,
}

export const localeOptions: { value: AppLocale; label: string }[] = [
  { value: 'zh-CN', label: '简体中文' },
  { value: 'en-US', label: 'English' },
]

function isAppLocale(value: string | null): value is AppLocale {
  return value === 'zh-CN' || value === 'en-US'
}

export function getInitialLocale(): AppLocale {
  const saved = localStorage.getItem(LOCALE_STORAGE_KEY)
  if (isAppLocale(saved)) return saved
  return navigator.language.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en-US'
}

export const i18n = createI18n({
  legacy: false,
  locale: getInitialLocale(),
  fallbackLocale: 'zh-CN' as Locale,
  messages: {
    'zh-CN': zhCN,
    'en-US': enUS,
  },
})

/** 当前语言标签（zh-CN / en-US），与后端 LocaleUtils 的规范化语言标签一致 */
export function getAppLocale(): AppLocale {
  return i18n.global.locale.value as AppLocale
}

let vueApp: App | null = null

/** 同步 Element Plus 全局配置，确保 ElMessage / ElMessageBox 等命令式组件使用当前语言 */
function syncElementLocale(locale: AppLocale) {
  if (!vueApp) return
  provideGlobalConfig({ locale: elementLocales[locale] }, vueApp, true)
}

export function installI18n(app: App) {
  vueApp = app
  app.use(i18n)
  const locale = i18n.global.locale.value as AppLocale
  document.documentElement.lang = locale
  syncElementLocale(locale)
}

export function setLocale(locale: AppLocale) {
  i18n.global.locale.value = locale
  localStorage.setItem(LOCALE_STORAGE_KEY, locale)
  document.documentElement.lang = locale
  syncElementLocale(locale)
}

export default i18n
