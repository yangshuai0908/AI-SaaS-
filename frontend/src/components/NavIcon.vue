<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ name: string }>()

const paths: Record<string, string> = {
  dashboard: 'M3 3h8v8H3V3Zm10 0h8v5h-8V3ZM3 13h8v8H3v-8Zm10 3h8v5h-8v-5Zm0-7h8v5h-8V9Z',
  workflows: 'M4 4h6v6H4V4Zm10 0h6v6h-6V4ZM4 14h6v6H4v-6Zm10 3h6v6h-6v-6ZM10 7h4m-4 10h4',
  document: 'M6 2h9l5 5v15H6V2Zm9 0v6h5M9 12h8M9 16h8M9 20h5',
  executions: 'M4 12a8 8 0 1 0 3-6.2M4 4v4h4M12 8v5l4 2',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm8-3c0 .6-.1 1.2-.2 1.8l2 1.5-2 3.4-2.4-1a8 8 0 0 1-3.1 1.8L14 22h-4l-.3-2.5a8 8 0 0 1-3.1-1.8l-2.4 1-2-3.4 2-1.5a8 8 0 0 1 0-3.6l-2-1.5 2-3.4 2.4 1a8 8 0 0 1 3.1-1.8L10 2h4l.3 2.5a8 8 0 0 1 3.1 1.8l2.4-1 2 3.4-2 1.5c.1.6.2 1.2.2 1.8Z',
}

const path = computed(() => paths[props.name] ?? paths.dashboard ?? '')
</script>

<template>
  <svg
    viewBox="0 0 24 24"
    class="h-5 w-5 shrink-0"
    fill="none"
    stroke="currentColor"
    stroke-width="1.7"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :d="path" />
  </svg>
</template>
