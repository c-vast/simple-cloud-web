import { watch, type Directive, type WatchStopHandle } from 'vue'
import { useUserStore } from '@/stores/user'

type PermissionElement = HTMLElement & {
  __permissionStop__?: WatchStopHandle
  __originalDisplay__?: string
}

/** 按钮级权限指令：v-permission="'system:user:remove'" 或 v-permission="['a', 'b']" */
export const permissionDirective: Directive<PermissionElement, string | string[]> = {
  mounted(el, binding) {
    const userStore = useUserStore()
    el.__originalDisplay__ = el.style.display
    const apply = () => {
      const allowed = userStore.hasPermission(binding.value)
      el.style.display = allowed ? (el.__originalDisplay__ ?? '') : 'none'
      if (allowed) el.removeAttribute('aria-hidden')
      else el.setAttribute('aria-hidden', 'true')
    }
    apply()
    el.__permissionStop__ = watch(() => userStore.permissions.slice(), apply)
  },
  updated(el, binding) {
    const userStore = useUserStore()
    const allowed = userStore.hasPermission(binding.value)
    el.style.display = allowed ? (el.__originalDisplay__ ?? '') : 'none'
    if (allowed) el.removeAttribute('aria-hidden')
    else el.setAttribute('aria-hidden', 'true')
  },
  unmounted(el) {
    el.__permissionStop__?.()
  },
}
