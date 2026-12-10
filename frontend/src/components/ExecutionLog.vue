<script setup lang="ts">
import WorkflowNode from './WorkflowNode.vue'
import type { ExecutionStep } from '@/types/domain'

defineProps<{ steps: ExecutionStep[] }>()

function formatTime(value: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleTimeString('zh-CN')
}
</script>

<template>
  <div>
    <p v-if="steps.length === 0" class="app-muted">暂无节点记录</p>
    <WorkflowNode
      v-for="(step, index) in steps"
      :key="step.id"
      :name="step.name"
      :status="step.status"
      :error="step.error ?? undefined"
      :index="index"
      :meta="`开始 ${formatTime(step.startedAt)} · 结束 ${formatTime(step.finishedAt)} · 耗时 ${step.duration ?? '—'} ms`"
    />
  </div>
</template>
