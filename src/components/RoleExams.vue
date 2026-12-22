<script setup lang="ts">
/** Every role exam of one model: which setting, when, how it went, and the command to take it over. */
import { computed, ref } from 'vue'
import { Check, Copy, X } from 'lucide-vue-next'
import type { RoleExam, RoleStanding } from '@/lib/modelIndex'
import { usePage } from '@/lib/ui'

const props = defineProps<{ roles: RoleStanding[] }>()
const { s } = usePage()
const t = computed(() => s.value.rolesPage)

const exams = computed(() => props.roles.flatMap((r) => r.exams.map((e, i) => ({ e, first: i === 0, span: r.exams.length }))))
function notes(e: RoleExam): string[] {
  return [
    !e.passed && e.checks && e.checks.passed === e.checks.total ? t.value.otherRule : null,
    e.repeats.length > 1 ? t.value.repeats(e.repeats.map((r) => `${r.passed}/${r.total}`).join(s.value.facts.listComma)) : null,
    e.replaced ? t.value.replaced : null,
    e.struck ? t.value.struck : null,
    e.legacy ? t.value.legacy : null,
  ].filter((n): n is string => n !== null)
}
const clientName = (e: RoleExam) => (e.client === 'API' ? t.value.directApi : e.client ?? s.value.notRecorded)

const copied = ref<RoleExam | null>(null)
async function copy(e: RoleExam) {
  await navigator.clipboard.writeText(e.adopt!)
  copied.value = e
  setTimeout(() => { if (copied.value === e) copied.value = null }, 1600)
}
</script>

<template>
  <table class="exams">
    <thead>
      <tr>
        <th scope="col">{{ s.filters.role }}</th><th scope="col">{{ t.result }}</th><th scope="col">{{ t.effort }}</th><th scope="col">{{ t.client }}</th>
        <th scope="col">{{ t.date }}</th><th scope="col">{{ t.checks }}</th><th scope="col">{{ t.evidence }}</th><th scope="col">{{ t.adopt }}</th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="({ e, first, span }, i) in exams" :key="i" :class="{ old: e.replaced, first }">
        <th v-if="first" scope="row" :rowspan="span" class="role">{{ s.roles[e.role] }}</th>
        <td class="res" :class="e.passed ? 'passed' : 'failed'"><component :is="e.passed ? Check : X" :size="15" :stroke-width="2.6" />{{ e.passed ? s.roleState.passed : s.roleState.failed }}</td>
        <td class="effort"><span class="wide">{{ s.effortWord(e.effort) }}</span><span class="slim">{{ s.effortFull(e.effort) }}</span></td>
        <td class="client">{{ clientName(e) }}</td>
        <td class="num nowrap date">{{ e.date ?? s.notRecorded }}</td>
        <td class="num checks"><span>{{ e.checks ? `${e.checks.passed}/${e.checks.total}` : s.notRecorded }}<span class="slim">{{ t.checksUnit }}</span></span><span v-if="notes(e).length" class="quiet note">{{ notes(e).join(s.facts.semicolon) }}</span></td>
        <td class="proof"><a v-if="e.evidenceUrl" class="link" :href="e.evidenceUrl" target="_blank" rel="noreferrer">{{ t.record }}</a><span v-else class="none">{{ s.notRecorded }}</span></td>
        <td class="adopt"><button v-if="e.adopt" type="button" class="copy" :title="e.adopt" @click="copy(e)"><Copy :size="13" />{{ copied === e ? t.copied : t.copy }}</button></td>
      </tr>
    </tbody>
  </table>
</template>

<style scoped>
@reference '../style.css';
.exams { width: 100%; border-collapse: separate; border-spacing: 0; font-size: 13.5px; }
th, td { padding: 6px 10px 6px 0; text-align: left; vertical-align: top; font-weight: 400; }
thead th { padding-bottom: 5px; border-bottom: 1px solid var(--ink); color: var(--ink-2); font-size: 13px; font-weight: 500; }
tbody td, tbody th { border-bottom: 1px solid var(--line-2); }
.role { font-weight: 600; white-space: nowrap; }
.res { white-space: nowrap; }
.res svg { display: inline-block; margin: -3px 5px 0 0; vertical-align: middle; }
.res.passed svg { color: var(--pass); }
.res.failed { color: var(--fail); }
.old td { color: var(--ink-3); }
.note { display: block; max-width: 260px; font-size: 12.5px; }
.copy { display: inline-flex; align-items: center; gap: 5px; color: var(--ink-2); white-space: nowrap; }
.copy:hover { color: var(--ink); text-decoration: underline; text-underline-offset: 3px; }
.slim { display: none; }
@media (width < theme(--breakpoint-narrow)) {
  .exams, tbody, th, td { display: block; }
  thead, .wide { display: none; }
  .slim { display: inline; }
  .exams { font-size: 14px; }
  /* The outcome and its setting, what it rests on, then what can be done with it. */
  tr { display: grid; grid-template-columns: 96px minmax(0, 1fr) auto; gap: 2px 12px; padding: 9px 0; border-bottom: 1px solid var(--line-2); }
  tbody td, tbody th { padding: 0; border: 0; }
  tr.first { border-top: 1px solid var(--line); padding-top: 12px; }
  .role { grid-column: 1 / -1; order: -2; font-size: 15px; }
  .res, .effort, .date { order: -1; }
  .res { font-weight: 600; }
  .date { text-align: right; }
  .checks { display: contents; }
  .checks > span:first-child, .client, .proof { color: var(--ink-2); font-size: 13.5px; }
  .client { grid-column: 2 / -1; order: 1; }
  .note { grid-column: 1 / -1; order: 2; max-width: none; font-size: 13px; }
  .proof, .adopt { order: 3; }
  .proof { grid-column: 1; }
  .proof .none { line-height: 44px; }
  .adopt { grid-column: 2 / -1; }
  .adopt:empty { display: none; }
  .proof a, .copy { display: inline-flex; align-items: center; min-width: 44px; min-height: 44px; }
}
</style>
