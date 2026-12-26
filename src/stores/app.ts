import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useAppStore = defineStore('app', () => {
  const sidebarCollapsed = ref(false)
  const mobileMenuOpen = ref(false)
  const isMobile = ref(typeof window !== 'undefined' && window.innerWidth < 768)

  function updateViewport() {
    isMobile.value = window.innerWidth < 768
    if (!isMobile.value) mobileMenuOpen.value = false
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('resize', updateViewport)
  }

  function toggleSidebar() {
    if (isMobile.value) {
      mobileMenuOpen.value = !mobileMenuOpen.value
    } else {
      sidebarCollapsed.value = !sidebarCollapsed.value
    }
  }

  function closeMobileMenu() {
    mobileMenuOpen.value = false
  }

  return { sidebarCollapsed, mobileMenuOpen, isMobile, toggleSidebar, closeMobileMenu, updateViewport }
})
