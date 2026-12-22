<script setup lang="ts">
/** Passed: filled tick. Failed: outlined cross. Passed in some settings only: a tick over a cross line. Not tested: a dash. */
import type { RoleState } from '@/lib/modelIndex'

defineProps<{ state: RoleState; title?: string }>()
</script>

<template>
  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
    <title v-if="title">{{ title }}</title>
    <rect width="14" height="14" fill="transparent" />
    <template v-if="state === 'passed'">
      <rect x="0.5" y="0.5" width="13" height="13" rx="2" fill="var(--pass)" />
      <path d="M3.4 7.2 6 9.8 10.7 4.6" fill="none" stroke="var(--page)" stroke-width="1.9" />
    </template>
    <template v-else-if="state === 'mixed'">
      <path d="M2.5.5h9a2 2 0 0 1 2 2L2.5 13.5a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z" fill="var(--pass)" />
      <path d="M2.4 5.3 4 6.9 7.2 3.3" fill="none" stroke="var(--page)" stroke-width="1.6" />
      <path d="M8.2 8.2 12.8 12.8M12.8 8.2 8.2 12.8" stroke="var(--fail)" stroke-width="1.6" />
    </template>
    <template v-else-if="state === 'failed'">
      <rect x="1" y="1" width="12" height="12" rx="2" fill="none" stroke="var(--fail)" stroke-width="1.3" />
      <path d="M4.4 4.4 9.6 9.6M9.6 4.4 4.4 9.6" stroke="var(--fail)" stroke-width="1.6" />
    </template>
    <path v-else d="M5 7H9" stroke="var(--mark)" stroke-width="1.5" />
  </svg>
</template>

<style scoped>
svg { flex: none; }
</style>
