<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import NavIcon from './NavIcon.vue'

defineProps<{ mobile?: boolean }>()
const emit = defineEmits<{ navigate: [] }>()

const route = useRoute()
const router = useRouter()
const selectedKeys = computed(() => [String(route.name ?? 'dashboard')])

const items = [
  { key: 'dashboard', label: '仪表盘' },
  { key: 'workflows', label: '工作流管理' },
  { key: 'document', label: 'AI 文档生成' },
  { key: 'executions', label: '执行记录' },
  { key: 'settings', label: '账号与设置' },
]

function onMenuClick(info: { key: string | number }): void {
  const key = String(info.key)
  if (key !== route.name) void router.push({ name: key })
  emit('navigate')
}
</script>

<template>
  <aside class="flex h-full w-60 flex-col border-r border-ink-200 bg-white">
    <div class="flex h-16 items-center gap-3 border-b border-ink-200 px-5">
      <div class="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-500 text-sm font-bold text-white">
        AI
      </div>
      <div class="min-w-0">
        <p class="truncate text-sm font-semibold text-ink-900">公文智能工作流</p>
        <p class="truncate text-xs text-ink-500">AI Workflow SaaS</p>
      </div>
    </div>
    <div class="px-3 py-4">
      <p class="px-3 pb-2 text-xs font-medium uppercase tracking-wider text-ink-500">工作空间</p>
      <a-menu
        mode="inline"
        theme="light"
        :selected-keys="selectedKeys"
        class="border-0 bg-transparent"
        @click="onMenuClick"
      >
        <a-menu-item v-for="item in items" :key="item.key">
          <template #icon><NavIcon :name="item.key" /></template>
          {{ item.label }}
        </a-menu-item>
      </a-menu>
    </div>
    <div class="mt-auto border-t border-ink-200 px-5 py-4 text-xs leading-6 text-ink-500">
      <p>核心链路</p>
      <p class="text-ink-700">需求 → 生成 → 确认 → 推送</p>
      <p v-if="mobile" class="mt-2 text-brand-600">移动端导航</p>
    </div>
  </aside>
</template>
