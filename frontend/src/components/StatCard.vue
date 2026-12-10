<script setup lang="ts">
defineProps<{
  title: string
  value: string | number
  hint?: string
  accent?: 'blue' | 'green' | 'amber' | 'violet'
}>()
</script>

<template>
  <div class="app-card p-5">
    <p class="text-sm text-ink-500">{{ title }}</p>
    <p class="mt-2 text-2xl font-semibold text-ink-900">{{ value }}</p>
    <p v-if="hint" class="mt-2 text-xs text-ink-500">{{ hint }}</p>
    <div
      class="mt-3 h-1 w-12 rounded-full"
      :class="{
        'bg-brand-500': accent === 'blue',
        'bg-green-500': accent === 'green',
        'bg-amber-500': accent === 'amber',
        'bg-violet-500': accent === 'violet',
      }"
    />
  </div>
</template>
