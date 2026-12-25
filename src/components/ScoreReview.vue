<script setup lang="ts">
/** The reviewed score table: groups of equal scores, what each score rests on, and what could not be checked. */
import { computed, ref } from 'vue'
import { reviewRows, type ReviewRow, type ScoreReview } from '@/lib/scoreReview'
import { usePage } from '@/lib/ui'

const props = defineProps<{ review: ScoreReview }>()
const { s } = usePage()
const t = computed(() => s.value.review)
const n = computed(() => props.review.totals)

const FIRST_GROUPS = 5
const all = ref(false)
const rows = computed(() => reviewRows(props.review))
const shown = computed(() => (all.value ? [...rows.value.ranked, ...rows.value.unranked] : rows.value.ranked.filter((r) => r.group! <= FIRST_GROUPS)))
const why = computed(() => Object.entries(n.value.unranked_why).sort((a, b) => b[1] - a[1]))

const thinking = (r: ReviewRow) => (r.thinking === null ? t.value.unknown : t.value.thinking[r.thinking])
const quant = (r: ReviewRow) => (r.quant === null ? t.value.unknown : r.quant === 'cloud' ? t.value.cloud : r.quant)
const runner = (r: ReviewRow) => (r.runner === 'own' ? t.value.ownRunner : r.runner)

const flags = (r: ReviewRow) => [
  r.read_solution > 0 && t.value.readSolution(r.read_solution),
  r.log_check === 'incomplete' && t.value.logIncomplete,
].filter((x): x is string => !!x)
const notes = (r: ReviewRow) => [
  ...r.reasons.map((x) => t.value.reason[x]),
  r.graded < props.review.tasks && t.value.tookOnly(r.graded),
  r.standing === 'ranked' && !r.ranked_by_old_rule && t.value.newRuleOnly,
  r.published_before !== null && t.value.before(r.passed, r.published_before),
  r.quant_is_current_service && t.value.quantNow,
].filter((x): x is string => !!x)
const details = (r: ReviewRow) => [
  r.split ? t.value.split(r.passed, r.split) : t.value.noSplit,
  t.value.parts(r.passed_shared9, r.passed_other25, r.unverifiable_other25, r.passed_seen8),
  r.runs.kind === 'once' ? t.value.once : r.runs.kind === 'several' ? t.value.several(r.runs.records, r.runs.same_setup, r.runs.used) : t.value.runsUnknown(r.runs.same_setup),
  ...r.missing.map((m) => t.value.missing(m.task_id, t.value.missingWhy[m.why])),
]
</script>

<template>
  <ul class="facts">
    <li><b>{{ t.ruleLead }}</b> {{ t.rule(n.ranked_by_old_rule, n.ranked) }}</li>
    <li><b>{{ t.groupLead }}</b> {{ t.groups(n.ranked, n.groups) }}</li>
    <li><b>{{ t.seenLead }}</b> {{ t.seen }}</li>
    <li><b>{{ t.readLead }}</b> {{ t.read }}</li>
    <li><b>{{ t.logLead }}</b> {{ t.log }}</li>
  </ul>

  <h3>{{ all ? t.allGroups(n.models) : t.firstGroups }}</h3>
  <p class="quiet help">{{ t.settingsHelp }}</p>
  <table class="num review">
    <thead><tr><th scope="col">{{ t.group }}</th><th scope="col">{{ s.model }}</th><th scope="col" class="r">{{ t.passed }}</th><th scope="col" class="r">{{ t.without }}</th><th scope="col">{{ t.effort }}</th><th scope="col">{{ t.quant }}</th><th scope="col">{{ t.runner }}</th><th scope="col">{{ t.notes }}</th></tr></thead>
    <tbody>
      <tr v-for="(r, i) in shown" :key="r.model" :class="{ start: r.group !== shown[i - 1]?.group, off: r.group === null }">
        <td class="group" :data-label="t.group">{{ r.group ?? t.none }}</td>
        <th scope="row">{{ r.model }}</th>
        <td class="r" :data-label="t.passed"><b>{{ r.passed }}</b></td>
        <td class="r" :data-label="t.without">{{ r.passed_without_seen8 }}</td>
        <td :data-label="t.effort">{{ thinking(r) }}</td>
        <td :data-label="t.quant">{{ quant(r) }}</td>
        <td :data-label="t.runner">{{ runner(r) }}</td>
        <td class="notes">
          <span v-for="x in flags(r)" :key="x" class="flag">{{ x }}</span>
          <span v-for="x in notes(r)" :key="x" class="note">{{ x }}</span>
          <details><summary>{{ t.details }}</summary><p v-for="x in details(r)" :key="x">{{ x }}</p></details>
        </td>
      </tr>
    </tbody>
  </table>
  <button type="button" class="ctl more" :aria-expanded="all" @click="all = !all">{{ all ? t.showFirst : t.showAll(n.models) }}</button>

  <h3>{{ t.trustTitle }}</h3>
  <ul>
    <li>{{ t.trust(n) }}</li>
    <li>{{ t.attempts(n.once, n.several) }}</li>
    <li>{{ t.missingOne(n.missing_one, n.missing_one_task_changed) }}</li>
  </ul>

  <h3>{{ t.unrankedTitle(n.models - n.ranked) }}</h3>
  <table class="num why">
    <thead><tr><th scope="col">{{ t.reasonTitle }}</th><th scope="col" class="r">{{ t.howMany }}</th></tr></thead>
    <tbody><tr v-for="[k, count] in why" :key="k"><td>{{ t.reason[k as keyof typeof t.reason] }}</td><td class="r">{{ count }}</td></tr></tbody>
  </table>

  <h3>{{ t.changeTitle }}</h3>
  <ul><li>{{ t.oldRule }}</li><li>{{ t.newRule }}</li></ul>
</template>

<style scoped>
@reference '../style.css';
ul { max-width: 860px; margin-top: 8px; padding-left: 18px; list-style: square; }
li { margin: 5px 0; }
b { font-weight: 600; }
h3 { margin-top: 24px; font-size: 15px; font-weight: 600; }
.help { margin-top: 2px; font-size: 13.5px; }
table { width: 100%; margin-top: 10px; border-collapse: separate; border-spacing: 0; font-size: 13.5px; }
th, td { padding: 7px 14px 7px 0; border-bottom: 1px solid var(--line-2); text-align: left; vertical-align: top; font-weight: 400; }
thead th { padding-top: 0; border-bottom-color: var(--ink); color: var(--ink-2); font-size: 13px; font-weight: 500; vertical-align: bottom; }
tbody th { font-weight: 600; }
.r { text-align: right; }
.review td, .review th { white-space: nowrap; }
.review .r + :not(.r) { padding-left: 14px; }
.review thead th { white-space: normal; }
.review .notes { width: 34%; white-space: normal; }
.start:not(:first-child) > * { border-top: 1px solid var(--mark); }
.off > * { color: var(--ink-2); }
.flag, .note { display: block; line-height: 19px; }
.flag { font-weight: 600; }
details { color: var(--ink-2); font-size: 12.5px; }
summary { width: fit-content; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; }
details p { margin: 3px 0; overflow-wrap: anywhere; }
.more { margin-top: 12px; }
.why { max-width: 460px; }
@media (width < theme(--breakpoint-narrow)) {
  .review, .review tbody { display: block; }
  .review thead { display: none; }
  .review tr { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 4px 14px; padding: 10px 0; border-bottom: 1px solid var(--line-2); }
  .review th, .review td, .review .start > * { width: auto; padding: 0; border: 0; text-align: left; white-space: normal; }
  .review .r + :not(.r) { padding-left: 0; }
  .review tbody th { order: -1; grid-column: 1 / -1; }
  .review .notes { grid-column: 1 / -1; width: auto; }
  .review td[data-label]::before { content: attr(data-label); display: block; color: var(--ink-3); font-size: 12px; }
  summary { display: flex; align-items: center; min-width: 44px; min-height: 44px; }
}
@media (width >= theme(--breakpoint-narrow)) and (pointer: coarse) { summary { display: flex; align-items: center; min-width: 44px; min-height: 44px; } }
@media (width < theme(--breakpoint-phone)) { .review tr { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
</style>
