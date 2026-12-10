<script setup lang="ts">
import { computed, ref } from 'vue'
import { useAppStore } from '@/stores/app'

defineProps<{ title: string }>()
const emit = defineEmits<{ 'toggle-menu': [] }>()

const appStore = useAppStore()
const refreshing = ref(false)

const healthColor = computed(() => {
  if (appStore.health === 'online') return 'success'
  if (appStore.health === 'offline') return 'error'
  return 'processing'
})

const healthLabel = computed(() => {
  if (appStore.health === 'online') return '服务在线'
  if (appStore.health === 'offline') return '服务离线'
  return '检测中'
})

async function refresh(): Promise<void> {
  refreshing.value = true
  try {
    await appStore.refreshStatus()
  } finally {
    refreshing.value = false
  }
}
</script>

<template>
  <header class="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-ink-200 bg-white px-4 sm:px-6">
    <div class="flex min-w-0 items-center gap-3">
      <a-button type="text" class="lg:hidden" aria-label="打开导航" @click="emit('toggle-menu')">
        <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="1.8">
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </a-button>
      <h1 class="truncate text-base font-semibold text-ink-900 sm:text-lg">{{ title }}</h1>
    </div>
    <div class="flex items-center gap-2 sm:gap-3">
      <div class="hidden items-center gap-2 md:flex">
        <a-tag :color="appStore.services.deepseek.configured ? 'blue' : 'default'">
          DeepSeek {{ appStore.services.deepseek.configured ? '已配置' : '未配置' }}
        </a-tag>
        <a-tag :color="appStore.services.feishu.configured ? 'green' : 'default'">
          飞书 {{ appStore.services.feishu.configured ? '已配置' : '未配置' }}
        </a-tag>
      </div>
      <a-tag :color="healthColor">{{ healthLabel }}</a-tag>
      <a-button size="small" :loading="refreshing" @click="refresh">刷新</a-button>
    </div>
  </header>
</template>
