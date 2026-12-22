<script setup lang="ts">
/** Six marks in a fixed order. The four states differ in shape, not only in colour. */
import { computed } from 'vue'
import StateMark from './StateMark.vue'
import type { RoleStanding } from '@/lib/modelIndex'
import { standingWords, usePage } from '@/lib/ui'

const props = defineProps<{ roles: RoleStanding[] }>()
const { s } = usePage()
const words = computed(() => props.roles.map((r) => `${s.value.roles[r.role]}${s.value.facts.colon}${standingWords(r, s.value)}`))
</script>

<template>
  <span class="marks" role="img" :aria-label="words.join(s.facts.stop + ' ')">
    <StateMark v-for="(r, i) in roles" :key="r.role" :state="r.state" :title="words[i]" />
  </span>
</template>

<style scoped>
.marks { display: inline-flex; gap: var(--mark-gap, 3px); vertical-align: middle; }
</style>
