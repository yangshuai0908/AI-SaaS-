<script setup lang="ts">
import { message } from 'ant-design-vue'
import * as echarts from 'echarts'
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { getDashboardOverview } from '@/api/dashboard'
import { toErrorMessage } from '@/api/request'
import StatCard from '@/components/StatCard.vue'
import {
  executionStatusMeta,
  type DashboardOverview,
  type Execution,
} from '@/types/domain'

const router = useRouter()
const overview = ref<DashboardOverview | null>(null)
const loading = ref(true)
const error = ref('')
const trendEl = ref<HTMLDivElement | null>(null)
const pieEl = ref<HTMLDivElement | null>(null)
let trendChart: ReturnType<typeof echarts.init> | null = null
let pieChart: ReturnType<typeof echarts.init> | null = null
let resizeObserver: ResizeObserver | null = null

const columns = [
  { title: '执行编号', dataIndex: 'id', key: 'id', width: 170 },
  { title: '工作流', dataIndex: 'workflowName', key: 'workflowName' },
  { title: '公文主题', dataIndex: ['input', 'title'], key: 'title' },
  { title: '开始时间', dataIndex: 'startedAt', key: 'startedAt', width: 160 },
  { title: '耗时', dataIndex: 'duration', key: 'duration', width: 100 },
  { title: '状态', dataIndex: 'status', key: 'status', width: 120 },
]

async function load(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    overview.value = await getDashboardOverview()
  } catch (caught) {
    error.value = toErrorMessage(caught)
  } finally {
    loading.value = false
  }
}

function formatTime(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

function formatDuration(duration: number | null): string {
  if (duration === null) return '—'
  return duration >= 1000 ? `${(duration / 1000).toFixed(1)} s` : `${duration} ms`
}

function statusMetaOf(status: Execution['status']) {
  return executionStatusMeta[status] ?? { label: status, color: 'default' }
}

function openExecution(record: Execution): void {
  void router.push({ name: 'executions', query: { id: record.id } })
}

function renderCharts(): void {
  const data = overview.value
  if (!data) return

  if (trendEl.value) {
    if (!trendChart) trendChart = echarts.init(trendEl.value)
    trendChart.setOption({
      grid: { left: 36, right: 16, top: 30, bottom: 28 },
      tooltip: { trigger: 'axis' },
      legend: { data: ['执行次数', '成功次数'], right: 0, top: 0 },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: data.trend.map((item) => item.date.slice(5)),
      },
      yAxis: { type: 'value', minInterval: 1 },
      series: [
        {
          name: '执行次数',
          type: 'line',
          smooth: true,
          data: data.trend.map((item) => item.total),
          itemStyle: { color: '#3b6cf0' },
          areaStyle: { color: 'rgba(59,108,240,0.12)' },
        },
        {
          name: '成功次数',
          type: 'line',
          smooth: true,
          data: data.trend.map((item) => item.success),
          itemStyle: { color: '#16a34a' },
        },
      ],
    })
  }

  if (pieEl.value && data.typeDistribution.length > 0) {
    if (!pieChart) pieChart = echarts.init(pieEl.value)
    pieChart.setOption({
      tooltip: { trigger: 'item' },
      legend: { bottom: 0 },
      series: [
        {
          type: 'pie',
          radius: ['45%', '68%'],
          center: ['50%', '45%'],
          data: data.typeDistribution,
          label: { formatter: '{b}: {c}' },
        },
      ],
    })
  }
}

watch(overview, async () => {
  await nextTick()
  renderCharts()
})

onMounted(async () => {
  await load()
  resizeObserver = new ResizeObserver(() => {
    trendChart?.resize()
    pieChart?.resize()
  })
  if (trendEl.value) resizeObserver.observe(trendEl.value)
  if (pieEl.value) resizeObserver.observe(pieEl.value)
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  trendChart?.dispose()
  pieChart?.dispose()
})

async function retry(): Promise<void> {
  await load()
  if (!error.value) message.success('数据已刷新')
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="app-page-title">运行概览</h2>
        <p class="app-muted mt-1">
          数据来自后端执行记录，未使用演示数据。更新时间：{{ overview ? formatTime(overview.generatedAt) : '—' }}
        </p>
      </div>
      <a-button :loading="loading" @click="retry">刷新数据</a-button>
    </div>

    <a-alert v-if="error" type="error" show-icon :message="error">
      <template #action><a-button size="small" @click="retry">重试</a-button></template>
    </a-alert>

    <a-spin :spinning="loading" class="block">
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="工作流总数"
          :value="overview?.workflowCount ?? 0"
          :hint="`已启用 ${overview?.enabledWorkflowCount ?? 0} 个`"
          accent="blue"
        />
        <StatCard
          title="执行次数"
          :value="overview?.executionCount ?? 0"
          hint="基于真实执行记录统计"
          accent="violet"
        />
        <StatCard
          title="成功率"
          :value="`${overview?.successRate ?? 0}%`"
          hint="按已完成执行计算"
          accent="green"
        />
        <StatCard
          title="最近执行"
          :value="overview?.recentExecutions[0] ? formatTime(overview.recentExecutions[0].startedAt) : '暂无'"
          hint="最新一条执行记录"
          accent="amber"
        />
      </div>

      <div class="mt-5 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <section class="app-card p-5 xl:col-span-2">
          <h3 class="mb-4 text-sm font-semibold text-ink-900">近 7 天执行趋势</h3>
          <div ref="trendEl" class="h-64 w-full" />
        </section>
        <section class="app-card p-5">
          <h3 class="mb-4 text-sm font-semibold text-ink-900">公文类型分布</h3>
          <div v-if="overview && overview.typeDistribution.length > 0" ref="pieEl" class="h-64 w-full" />
          <a-empty v-else description="暂无执行数据" class="flex h-64 flex-col justify-center" />
        </section>
      </div>

      <div class="mt-5 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <section class="app-card p-5 xl:col-span-2">
          <div class="mb-4 flex items-center justify-between">
            <h3 class="text-sm font-semibold text-ink-900">最近执行记录</h3>
            <a-button type="link" size="small" @click="router.push({ name: 'executions' })">
              查看全部
            </a-button>
          </div>
          <a-table
            :columns="columns"
            :data-source="overview?.recentExecutions ?? []"
            row-key="id"
            size="small"
            :pagination="false"
            :scroll="{ x: 760 }"
            class="cursor-pointer"
            @row="openExecution($event as Execution)"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'id'">
                <span class="font-mono text-xs text-ink-500">{{ (record as Execution).id.slice(0, 8) }}</span>
              </template>
              <template v-else-if="column.key === 'title'">
                <span class="line-clamp-1">{{ (record as Execution).input.title }}</span>
              </template>
              <template v-else-if="column.key === 'startedAt'">
                {{ formatTime((record as Execution).startedAt) }}
              </template>
              <template v-else-if="column.key === 'duration'">
                {{ formatDuration((record as Execution).duration) }}
              </template>
              <template v-else-if="column.key === 'status'">
                <a-tag :color="statusMetaOf((record as Execution).status).color">
                  {{ statusMetaOf((record as Execution).status).label }}
                </a-tag>
              </template>
            </template>
          </a-table>
        </section>

        <section class="app-card space-y-4 p-5">
          <h3 class="text-sm font-semibold text-ink-900">服务配置状态</h3>
          <div v-for="item in [overview?.services.deepseek, overview?.services.feishu]" :key="item?.label" class="rounded-lg border border-ink-200 p-3">
            <div class="flex items-center justify-between gap-2">
              <span class="text-sm font-medium text-ink-900">{{ item?.label }}</span>
              <a-tag :color="item?.configured ? 'success' : 'warning'">
                {{ item?.configured ? '已配置' : '未配置' }}
              </a-tag>
            </div>
            <p class="app-muted mt-1">{{ item?.detail }}</p>
          </div>
          <a-button block @click="router.push({ name: 'settings' })">前往系统设置</a-button>
        </section>
      </div>
    </a-spin>
  </div>
</template>
