<script setup lang="ts">
/** The questions people arrive with, each already answered. A click applies it as plain filters. */
import { computed } from 'vue'
import { DEFAULT_STATE, QUESTIONS, QUESTION_VIEWS, activeQuestion, answerTo, type Answer, type QuestionId } from '@/lib/pageState'
import { NO_FILTER } from '@/lib/modelIndex'
import { formatMeasure, modelIndex, usePage } from '@/lib/ui'

const { state, s, patch } = usePage()
const answers = computed(() => QUESTIONS.map((id) => answerTo(modelIndex.value, id)))
const active = computed(() => activeQuestion(state.value))

function value(a: Answer): string {
  const r = a.top!
  if (a.id === 'fast') return `${formatMeasure('solved', r.readings.solved.value)} ${s.value.chart.perHour}`
  if (a.id === 'cheap') return formatMeasure('cost', r.readings.cost.value)!
  return `${r.result.passed}/${r.result.graded}`
}
const note = (a: Answer) =>
  a.id === 'roles' ? s.value.qualify(a.count) : a.tied ? s.value.tiedWith(a.tied) : s.value.clearLead

function pick(id: QuestionId) {
  if (active.value === id) {
    void patch({ ...NO_FILTER, sort: DEFAULT_STATE.sort, x: DEFAULT_STATE.x, y: DEFAULT_STATE.y, openRow: null })
  } else void patch({ ...QUESTION_VIEWS[id], openRow: null })
}
</script>

<template>
  <div class="strip" role="group" :aria-label="s.questionsLabel">
    <button v-for="a in answers" :key="a.id" type="button" class="cell fade" :aria-pressed="active === a.id" @click="pick(a.id)">
      <span class="q">{{ s.questions[a.id] }}</span>
      <template v-if="a.top">
        <span class="who">{{ a.top.model.name }}</span>
        <span class="why num"><b>{{ value(a) }}</b>{{ s.facts.comma }}{{ note(a) }}</span>
      </template>
      <span v-else class="who">{{ s.noAnswer }}</span>
    </button>
  </div>
</template>

<style scoped>
@reference '../style.css';
.strip { display: grid; grid-template-columns: repeat(5, 1fr); border-block: 1px solid var(--line); }
.cell { position: relative; display: flex; flex-direction: column; min-width: 0; padding: 11px 14px 10px; text-align: left; }
.cell + .cell { border-left: 1px solid var(--line); }
.cell:hover { background: var(--hover); }
.cell::before { content: ''; position: absolute; inset: -1px 0 auto; height: 4px; background: transparent; }
.cell[aria-pressed='true']::before { background: var(--accent); }
.cell[aria-pressed='true'] { background: var(--sunk); }
.q { color: var(--ink-2); font-size: 13px; }
.who { font-size: 18px; font-weight: 600; line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.why { color: var(--ink-3); font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.why b { color: var(--ink); font-weight: 600; }
.cell:focus-visible { outline-offset: -2px; z-index: 1; }
@media (width < theme(--breakpoint-narrow)) {
  /* The same three lines in every cell, also when a question needs two. */
  .strip { grid-template-rows: auto auto auto; }
  .cell { display: grid; grid-row: span 3; grid-template-rows: subgrid; align-items: start; gap: 0; padding: 11px 6px 10px 10px; }
  .q { line-height: 1.3; }
  .who { font-size: 15px; }
  .why { white-space: normal; }
}
@media (width < theme(--breakpoint-phone)) {
  /* All five answers in one look: the question left, its model right. */
  .strip { display: block; }
  .cell { grid-template: "q who" "q why" / minmax(0, 9fr) minmax(0, 11fr); align-items: center; column-gap: 12px; width: 100%; min-height: 50px; padding: 5px var(--gutter); }
  .cell + .cell { border-top: 1px solid var(--line-2); border-left: 0; }
  .cell::before { inset: 0 auto 0 0; width: 4px; height: auto; }
  .q { grid-area: q; font-size: 14px; }
  .who { grid-area: who; align-self: end; font-size: 16px; line-height: 1.25; }
  .why { grid-area: why; align-self: start; font-size: 12.5px; line-height: 1.3; }
}
</style>
