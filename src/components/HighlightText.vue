<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  /** 原始字段值，无高亮片段时展示 */
  text?: string | null
  /** ES 返回的高亮片段，命中词由 <em> 包裹 */
  fragment?: string | null
  /** 展示为多段高亮片段时，用省略号分隔 */
  fragments?: string[] | null
}>()

interface Segment {
  text: string
  match: boolean
}

function decodeEntities(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
}

function splitHighlight(value: string): Segment[] {
  const segments: Segment[] = []
  const pattern = /<em>([\s\S]*?)<\/em>/g
  let lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = pattern.exec(value)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ text: decodeEntities(value.slice(lastIndex, match.index)), match: false })
    }
    segments.push({ text: decodeEntities(match[1] ?? ''), match: true })
    lastIndex = pattern.lastIndex
  }
  if (lastIndex < value.length) {
    segments.push({ text: decodeEntities(value.slice(lastIndex)), match: false })
  }
  return segments
}

const segments = computed<Segment[]>(() => {
  const source = props.fragments?.length
    ? props.fragments.join(' … ')
    : props.fragment || props.text || ''
  return splitHighlight(source)
})
</script>

<template>
  <span>
    <template v-for="(seg, index) in segments" :key="index">
      <em v-if="seg.match" class="log-highlight">{{ seg.text }}</em>
      <template v-else>{{ seg.text }}</template>
    </template>
  </span>
</template>

<style scoped>
.log-highlight {
  font-style: normal;
  color: #b45309;
  background: #fef3c7;
  border-radius: 2px;
  padding: 0 2px;
}
</style>
