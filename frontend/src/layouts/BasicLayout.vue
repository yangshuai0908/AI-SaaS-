<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import AppHeader from '@/components/AppHeader.vue'
import AppSidebar from '@/components/AppSidebar.vue'
import { useAppStore } from '@/stores/app'

const route = useRoute()
const appStore = useAppStore()
const title = computed(() => (route.meta.title as string | undefined) ?? '仪表盘')
const mobileOpen = ref(false)
let timer: number | undefined

onMounted(() => {
  void appStore.refreshStatus()
  timer = window.setInterval(() => void appStore.refreshStatus(), 60_000)
})

onBeforeUnmount(() => {
  if (timer !== undefined) window.clearInterval(timer)
})
</script>

<template>
  <div class="min-h-screen bg-ink-50 lg:flex">
    <div class="hidden lg:sticky lg:top-0 lg:block lg:h-screen lg:shrink-0 lg:self-start">
      <AppSidebar />
    </div>
    <a-drawer
      placement="left"
      :width="240"
      :open="mobileOpen"
      :body-style="{ padding: 0 }"
      @close="mobileOpen = false"
    >
      <AppSidebar mobile @navigate="mobileOpen = false" />
    </a-drawer>
    <div class="flex min-w-0 flex-1 flex-col">
      <AppHeader :title="title" @toggle-menu="mobileOpen = true" />
      <main class="min-h-[calc(100vh-4rem)] flex-1 p-4 sm:p-6">
        <RouterView />
      </main>
    </div>
  </div>
</template>
