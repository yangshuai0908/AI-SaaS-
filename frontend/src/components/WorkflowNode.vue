<script setup lang="ts">
import { computed } from 'vue'
import { stepStatusMeta, type StepStatus } from '@/types/domain'

const props = withDefaults(
  defineProps<{
    name: string
    description?: string
    status?: StepStatus
    meta?: string
    error?: string
    index?: number
  }>(),
  { description: '', meta: '', error: '' },
)

const statusInfo = computed(() => (props.status ? stepStatusMeta[props.status] : null))

const dotClass = computed(() => {
  switch (props.status) {
    case 'success':
      return 'border-green-500 bg-green-500'
    case 'running':
      return 'border-brand-500 bg-brand-500 animate-pulse'
    case 'failed':
      return 'border-red-500 bg-red-500'
    default:
      return 'border-ink-200 bg-white'
  }
})
</script>

<template>
  <div class="flex gap-3">
    <div class="flex w-5 flex-col items-center">
      <div class="mt-1 h-3 w-3 shrink-0 rounded-full border-2" :class="dotClass" />
      <div class="mt-1 w-px flex-1 bg-ink-200" />
    </div>
    <div class="min-w-0 flex-1 pb-5">
      <div class="flex flex-wrap items-center gap-2">
        <span v-if="index !== undefined" class="text-xs font-medium text-ink-500">{{ index + 1 }}.</span>
        <span class="text-sm font-medium text-ink-900">{{ name }}</span>
        <a-tag v-if="statusInfo" :color="statusInfo.color" class="!m-0">{{ statusInfo.label }}</a-tag>
      </div>
      <p v-if="description" class="app-muted mt-1">{{ description }}</p>
      <p v-if="meta" class="mt-1 text-xs text-ink-500">{{ meta }}</p>
      <p v-if="error" class="mt-1 text-xs text-red-600">{{ error }}</p>
    </div>
  </div>
</template>
