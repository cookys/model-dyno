<script setup lang="ts">
/** One role of one model: which settings passed, which failed, and when. */
import { computed } from 'vue'
import StateMark from './StateMark.vue'
import type { RoleStanding } from '@/lib/modelIndex'
import { outcomesOf } from '@/lib/roles'
import { formatMonth, usePage, waysWords } from '@/lib/ui'

const props = defineProps<{ standing: RoleStanding }>()
const { s } = usePage()
const outcomes = computed(() => outcomesOf(props.standing))
</script>

<template>
  <span v-if="!outcomes.length" class="line untested"><StateMark state="untested" /><span class="sr">{{ s.roleState.untested }}</span></span>
  <span v-for="o in outcomes" v-else :key="String(o.passed)" class="line" :class="{ failed: !o.passed }">
    <StateMark :state="o.passed ? 'passed' : 'failed'" />
    <span class="words"><span class="sr">{{ o.passed ? s.roleState.passed : s.roleState.failed }}{{ s.facts.colon }}</span>{{ waysWords(o, s) }}</span>
    <span class="date num">{{ formatMonth(o.date) ?? s.notRecorded }}</span>
  </span>
</template>

<style scoped>
.line { max-width: 240px; display: flex; align-items: baseline; gap: 6px; line-height: 18px; }
.line :deep(svg) { align-self: flex-start; margin-top: 2px; }
.words { min-width: 0; }
.failed .words { color: var(--fail); }
.date { margin-left: auto; color: var(--ink-3); font-size: 12px; white-space: nowrap; }
</style>
