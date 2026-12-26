<script setup lang="ts">
import { computed } from 'vue'
import { useAppStore } from '@/stores/app'

const props = withDefaults(defineProps<{
  total: number
  page: number
  size: number
  pageSizes?: number[]
}>(), {
  pageSizes: () => [10, 20, 50],
})

const emit = defineEmits<{
  'update:page': [value: number]
  'update:size': [value: number]
}>()

const appStore = useAppStore()
const layout = computed(() => appStore.isMobile ? 'prev, pager, next' : 'total, sizes, prev, pager, next, jumper')
</script>

<template>
  <div class="table-footer">
    <el-pagination
      :current-page="props.page"
      :page-size="props.size"
      :page-sizes="props.pageSizes"
      :total="props.total"
      :layout="layout"
      background
      @current-change="emit('update:page', $event)"
      @size-change="emit('update:size', $event)"
    />
  </div>
</template>
