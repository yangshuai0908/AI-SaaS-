<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAppStore } from '@/stores/app'
import { useAuthStore } from '@/stores/auth'

defineProps<{ title: string }>()
const emit = defineEmits<{ 'toggle-menu': [] }>()

const router = useRouter()
const appStore = useAppStore()
const auth = useAuthStore()
const refreshing = ref(false)
const accountLoading = ref(false)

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

async function onAccountClick(key: string): Promise<void> {
  if (key === 'settings') {
    await router.push({ name: 'settings' })
    return
  }
  if (key === 'logout') {
    accountLoading.value = true
    try {
      await auth.signOut()
      await router.replace({ name: 'login' })
    } finally {
      accountLoading.value = false
    }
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
      <a-dropdown>
        <a-button size="small" :loading="accountLoading">
          {{ auth.user?.email ?? '账号' }} ▾
        </a-button>
        <template #overlay>
          <a-menu @click="onAccountClick($event.key as string)">
            <a-menu-item key="settings">账号与设置</a-menu-item>
            <a-menu-item key="logout">退出登录</a-menu-item>
          </a-menu>
        </template>
      </a-dropdown>
    </div>
  </header>
</template>
