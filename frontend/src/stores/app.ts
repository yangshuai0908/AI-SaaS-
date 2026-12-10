import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getDashboardOverview } from '@/api/dashboard'
import { apiRequest } from '@/api/request'
import type { ConfigStatus, HealthData } from '@/types/domain'

const unknownStatus = (label: string, detail: string): ConfigStatus => ({ configured: false, label, detail })

export const useAppStore = defineStore('app', () => {
  const health = ref<'checking' | 'online' | 'offline'>('checking')
  const services = ref<{
    deepseek: ConfigStatus
    feishu: ConfigStatus
  }>({
    deepseek: unknownStatus('DeepSeek', '状态检测中'),
    feishu: unknownStatus('飞书机器人', '状态检测中'),
  })
  const lastCheckedAt = ref<string | null>(null)

  async function refreshStatus(): Promise<void> {
    const [healthResult, overviewResult] = await Promise.allSettled([
      apiRequest<HealthData>({ url: '/health', method: 'GET' }),
      getDashboardOverview(),
    ])
    health.value = healthResult.status === 'fulfilled' && healthResult.value.status === 'ok' ? 'online' : 'offline'
    if (overviewResult.status === 'fulfilled') {
      services.value = overviewResult.value.services
    }
    lastCheckedAt.value = new Date().toISOString()
  }

  return { health, services, lastCheckedAt, refreshStatus }
})
