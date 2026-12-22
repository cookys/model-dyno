<script setup lang="ts">
/** Six marks in a fixed order. Passed, failed and not tested differ in shape, not only in colour. */
import { computed } from 'vue'
import type { RoleStanding } from '@/lib/modelIndex'
import type { Strings } from '@/lib/nextStrings'

const props = defineProps<{ roles: RoleStanding[]; s: Strings }>()
const words = computed(() => props.roles.map((r) => `${props.s.roles[r.role]}: ${props.s.roleState[r.state]}`))
</script>

<template>
  <span class="marks" role="img" :aria-label="words.join(', ')">
    <svg v-for="(r, i) in roles" :key="r.role" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <title>{{ words[i] }}</title>
      <rect width="14" height="14" fill="transparent" />
      <template v-if="r.state === 'passed'">
        <rect x="0.5" y="0.5" width="13" height="13" rx="2" fill="var(--pass)" />
        <path d="M3.4 7.2 6 9.8 10.7 4.6" fill="none" stroke="var(--page)" stroke-width="1.9" />
      </template>
      <template v-else-if="r.state === 'failed'">
        <rect x="1" y="1" width="12" height="12" rx="2" fill="none" stroke="var(--fail)" stroke-width="1.3" />
        <path d="M4.4 4.4 9.6 9.6M9.6 4.4 4.4 9.6" stroke="var(--fail)" stroke-width="1.6" />
      </template>
      <path v-else d="M5 7H9" stroke="var(--mark)" stroke-width="1.5" />
    </svg>
  </span>
</template>

<style scoped>
.marks { display: inline-flex; gap: 3px; vertical-align: middle; }
</style>
