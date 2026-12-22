<script setup lang="ts">
/** One model: its numbers, where they stand, everything that was tried, and how to repeat it. */
import { computed, ref, watchEffect } from 'vue'
import { RouterLink } from 'vue-router'
import { useMediaQuery } from '@vueuse/core'
import { ArrowLeft, Check, X } from 'lucide-vue-next'
import ModelTableRow from '@/components/next/ModelTableRow.vue'
import ModelList from '@/components/next/ModelList.vue'
import FieldStrip from '@/components/next/FieldStrip.vue'
import SlotBadge from '@/components/next/SlotBadge.vue'
import { fieldPosition, leadersByPass, representativeRow, rowOf, weightsSource, type FieldPosition, type MeasureId, type ModelRow } from '@/lib/modelIndex'
import type { ColumnId } from '@/lib/nextState'
import { TABLE_SCALE_FROM, clientWords, formatMeasure, formatMonth, modelIndex, placeNoted, placeWords, setupWords, usePage } from '@/lib/nextUi'

const props = defineProps<{ id: string }>()
const { s, linkTo, slotOf, isFull, toggle } = usePage()
const phone = useMediaQuery('(max-width: 719px)')

const model = computed(() => modelIndex.value.byId.get(props.id) ?? null)
const row = computed(() => (model.value ? representativeRow(model.value) : null))
const slot = computed(() => (row.value ? slotOf(row.value) : null))

const SHOWN: MeasureId[] = ['pass', 'solved', 'toks', 'cost', 'tokens', 'weights']
const numbers = computed(() => (row.value ? SHOWN.map((id) => ({
  id,
  value: formatMeasure(id, row.value!.readings[id].value),
  from: row.value!.readings[id].from,
  position: fieldPosition(modelIndex.value, row.value!, id),
})) : []))
function rankWords(p: FieldPosition | null): string {
  if (!p) return ''
  return `${s.value.page.rank(p.rank, p.of, p.place)}${p.tiedWithBest ? s.value.facts.comma + s.value.page.tieBest : ''}`
}
const basis = computed(() => {
  const { result, pickedFrom, standing } = row.value!
  const t = s.value
  const parts = [`${result.passed}/${result.graded}`, result.exam.label, result.date ?? t.notRecorded, ...(pickedFrom > 1 ? [t.table.bestOf(pickedFrom)] : [])]
  return `${parts.join(t.facts.comma)}${t.facts.stop}${t.facts.space}${t.standingHelp[standing]}`
})
const edge = computed(() => leadersByPass(modelIndex.value.models.map((m) => representativeRow(m)!))?.top.result.lo ?? null)

const COLS: ColumnId[] = ['pass', 'solved', 'toks', 'cost', 'tested']
const FIRST = 8
const all = ref(false)
const setups = computed<ModelRow[]>(() => model.value?.setups.map((x) => rowOf(model.value!, x)) ?? [])
const listed = computed(() => (all.value ? setups.value : setups.value.slice(0, FIRST)))
const top = computed(() => {
  const out: Partial<Record<ColumnId, number>> = {}
  for (const c of ['solved', 'toks', 'cost'] as const) out[c] = Math.max(0, ...setups.value.map((r) => r.readings[c].value ?? 0))
  return out
})

const seats = computed(() => model.value?.roles.flatMap((r) => r.seats.map((seat) => ({ role: r.role, seat }))) ?? [])
const recorded = computed(() => {
  const x = row.value?.setup
  if (!x) return []
  const t = s.value
  const list: Array<[string, string | null]> = [
    [t.rows.engine, x.engine], [t.rows.quant, x.quant], [t.rows.draft, x.draft === 'none' ? t.draftNone : x.draft],
    [t.rows.thinking, x.thinking && (t.thinkingOnly[x.thinking] ?? x.thinking)], [t.rows.effort, x.effort && t.effortOnly(x.effort)],
    [t.page.context, x.contextK ? `${x.contextK}K` : null], ['KV', x.kv], [t.rows.client, clientWords(x, t)], [t.rows.runsOn, placeNoted(x, t)],
  ]
  return list.filter((f): f is [string, string] => f[1] !== null)
})
const source = computed(() => (model.value && row.value ? weightsSource(model.value, row.value.setup) : null))
const repoUrl = computed(() => (source.value && /^[\w.-]+\/[\w.-]+$/.test(source.value.repo) ? `https://huggingface.co/${source.value.repo}` : null))

const copied = ref(false)
async function copy(text: string) {
  await navigator.clipboard.writeText(text)
  copied.value = true
  setTimeout(() => { copied.value = false }, 1600)
}
watchEffect(() => { document.title = `${model.value?.name ?? s.value.page.missing} | ${s.value.site}` })
</script>

<template>
  <div class="model">
    <RouterLink :to="linkTo('/next')" class="back"><ArrowLeft :size="15" />{{ s.page.back }}</RouterLink>
    <h1 v-if="!model || !row">{{ s.page.missing }}</h1>
    <template v-else>
      <div class="title">
        <h1>{{ model.name }}</h1>
        <button type="button" class="ctl" :class="{ solid: slot === null }" :disabled="slot === null && isFull" @click="toggle(row)">
          <SlotBadge v-if="slot !== null" small :slot-index="slot" />{{ slot === null ? s.page.add : s.page.added }}
        </button>
      </div>
      <p class="quiet facts">
        <span v-if="model.maker">{{ model.maker }}</span>
        <span>{{ model.places.map((p) => s.place[p]).join(s.facts.listComma) }}</span>
        <span v-if="model.openWeights">{{ s.page.openWeights }}</span>
        <span>{{ s.page.released }}{{ s.facts.colon }}{{ model.released ?? s.notRecorded }}</span>
      </p>

      <section>
        <h2>{{ row.standing === 'ranked' ? s.page.headline : s.page.headlineOther }}</h2>
        <p class="how">{{ [...setupWords(row.setup, s, 'main'), placeWords(row.setup, s)].join(s.facts.listComma) }}</p>
        <p class="quiet num">{{ basis }}</p>
        <dl class="numbers">
          <div v-for="n in numbers" :key="n.id">
            <dt>{{ s.measures[n.id] }}</dt>
            <dd class="num"><b v-if="n.value">{{ n.value }}</b><span v-else class="none">{{ s.notRecorded }}</span></dd>
            <dd class="strip"><FieldStrip v-if="n.position && n.position.of > 1" :position="n.position" /></dd>
            <dd class="rank quiet num">{{ rankWords(n.position) }}</dd>
          </div>
        </dl>
        <p class="quiet help">{{ s.page.positionHelp }}</p>
      </section>

      <section>
        <h2>{{ s.page.setups }} <span class="quiet num">{{ setups.length }}</span></h2>
        <p class="quiet help">{{ s.page.setupsHelp }}</p>
        <ModelList v-if="phone" setups :rows="listed" :best="edge" />
        <table v-else class="setups">
          <colgroup><col style="width: 38px" /><col /><col style="width: 200px" /><col style="width: 170px" /><col style="width: 130px" /><col style="width: 120px" /><col style="width: 76px" /></colgroup>
          <thead><tr>
            <th><span class="sr">{{ s.tray.title }}</span></th><th scope="col">{{ s.page.setup }}</th>
            <th v-for="c in COLS" :key="c" scope="col">{{ s.columns[c] }}<span v-if="c === 'pass'" class="scale num"><span>{{ TABLE_SCALE_FROM * 100 }}%</span><span>100%</span></span></th>
          </tr></thead>
          <tbody><ModelTableRow v-for="r in listed" :key="r.setup.code" sub :row="r" :open="false" :hot="false" :cols="COLS" :edge="edge" :top="top" /></tbody>
        </table>
        <button v-if="setups.length > FIRST" type="button" class="ctl more" @click="all = !all">{{ all ? s.page.showFewer : s.page.showAll(setups.length) }}</button>
      </section>

      <section>
        <h2>{{ s.page.roles }}</h2>
        <p class="quiet help">{{ seats.length ? s.page.rolesHelp : s.page.noRoles }}</p>
        <div v-if="seats.length" class="roles-scroll">
          <table class="roles">
            <thead><tr><th scope="col">{{ s.filters.role }}</th><th scope="col">{{ s.page.result }}</th><th scope="col">{{ s.page.runner }}</th><th scope="col">{{ s.page.score }}</th><th scope="col">{{ s.page.date }}</th><th scope="col">{{ s.page.evidence }}</th></tr></thead>
            <tbody>
              <tr v-for="({ role, seat }, i) in seats" :key="i">
                <th scope="row">{{ s.roles[role] }}</th>
                <td><span class="res" :class="seat.state"><Check v-if="seat.state === 'passed'" :size="15" :stroke-width="2.6" /><X v-else :size="15" :stroke-width="2.6" />{{ s.roleState[seat.state] }}</span></td>
                <td>{{ [seat.runner, seat.effort && s.effort(seat.effort)].filter(Boolean).join(s.facts.listComma) }}</td>
                <td class="num">{{ seat.score }}<span v-if="seat.attempts > 1" class="quiet">, {{ s.page.attempts(seat.attempts) }}</span><span v-if="seat.struck" class="quiet">, {{ s.page.struck }}</span></td>
                <td class="num nowrap">{{ seat.date ?? s.notRecorded }}</td>
                <td><a v-if="seat.evidenceUrl" class="link" :href="seat.evidenceUrl" target="_blank" rel="noreferrer">{{ s.page.record }}</a><span v-else class="none">{{ s.notRecorded }}</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2>{{ s.page.run }}</h2>
        <template v-if="row.setup.recipe">
          <p class="quiet help">{{ s.page.runNote }}</p>
          <div class="command"><code>{{ row.setup.recipe.command }}</code><button type="button" class="ctl" @click="copy(row.setup.recipe.command)">{{ copied ? s.page.copied : s.page.copy }}</button></div>
        </template>
        <p v-else-if="row.setup.place === 'cloud'" class="help">{{ row.setup.servedBy ? s.page.cloudRun(row.setup.servedBy) : s.cloudUnknown }}</p>
        <template v-else>
          <p class="quiet help">{{ s.page.noRecipe }}</p>
          <dl class="pairs"><div v-for="[k, v] in recorded" :key="k"><dt>{{ k }}</dt><dd>{{ v }}</dd></div></dl>
        </template>
      </section>

      <section>
        <h2>{{ s.page.sources }}</h2>
        <dl class="pairs">
          <div><dt>{{ s.page.maker }}</dt><dd>{{ model.maker ?? s.notRecorded }}</dd></div>
          <div><dt>{{ s.page.weightsFrom }}</dt><dd><a v-if="repoUrl" class="link" :href="repoUrl" target="_blank" rel="noreferrer">{{ source?.repo }}</a><template v-else>{{ source?.repo ?? s.notRecorded }}</template><p v-if="source && !source.own" class="note">{{ s.page.otherWeights(source.quant) }}</p></dd></div>
          <div><dt>{{ s.page.licence }}</dt><dd>{{ model.licence ?? s.notRecorded }}</dd></div>
          <div><dt>{{ s.page.released }}</dt><dd class="num">{{ model.released ?? s.notRecorded }}</dd></div>
        </dl>
      </section>

      <details class="evidence">
        <summary>{{ s.page.evidencePanel }}</summary>
        <dl class="pairs">
          <div><dt>{{ s.page.exam }}</dt><dd class="num">{{ row.result.exam.label }}<template v-if="row.result.exam.date">, {{ formatMonth(row.result.exam.date) }}</template></dd></div>
          <div v-if="numbers.some((n) => n.from)"><dt>{{ s.page.twin }}</dt><dd>{{ numbers.find((n) => n.from)!.from }}</dd></div>
          <div><dt>{{ s.page.runs }}</dt><dd class="num">{{ row.result.runs ?? s.notRecorded }}</dd></div>
          <div><dt>{{ s.page.gate }}</dt><dd>{{ row.result.gate ?? s.notRecorded }}</dd></div>
          <div v-if="row.setup.place === 'cloud'"><dt>{{ s.page.clientMachine }}</dt><dd>{{ row.setup.clientMachine ?? s.notRecorded }}</dd></div>
          <div><dt>{{ s.page.examId }}</dt><dd><code>{{ row.result.exam.version }}</code></dd></div>
          <div><dt>{{ s.page.cell }}</dt><dd><code>{{ row.result.cell.cell ?? s.notRecorded }}</code></dd></div>
        </dl>
      </details>
    </template>
  </div>
</template>

<style scoped>
.model { max-width: 1120px; margin: 0 auto; padding: 14px 24px 64px; }
.back { display: inline-flex; align-items: center; gap: 5px; height: 32px; color: var(--ink-2); font-size: 13.5px; }
.back:hover { color: var(--ink); text-decoration: underline; text-underline-offset: 3px; }
.title { display: flex; align-items: center; gap: 18px; }
.title h1 { font-size: 32px; }
.facts { display: flex; flex-wrap: wrap; gap: 2px 18px; margin-top: 4px; }
section { margin-top: 34px; }
h2 .quiet { font-weight: 400; }
.help { margin-top: 2px; font-size: 13.5px; }
.how { margin-top: 4px; font-size: 15px; }
.numbers { margin-top: 12px; border-top: 1px solid var(--ink); }
.numbers > div { display: grid; grid-template-columns: 210px 110px minmax(0, 1fr) 250px; align-items: center; gap: 14px; min-height: 44px; border-bottom: 1px solid var(--line-2); }
.numbers dt { color: var(--ink-2); }
.numbers b { font-size: 20px; font-weight: 600; }
.rank { font-size: 13px; }
table { width: 100%; border-collapse: separate; border-spacing: 0; margin-top: 10px; }
.setups { table-layout: fixed; }
.setups :deep(tr > *) { background: none; }
.setups :deep(tr:hover > *) { background: var(--hover); }
thead th { position: relative; padding: 0 8px 6px; border-bottom: 1px solid var(--ink); color: var(--ink-2); font-size: 13px; font-weight: 500; text-align: left; }
.scale { position: absolute; left: 92px; right: 10px; bottom: 6px; display: flex; justify-content: space-between; color: var(--ink-3); font-size: 11px; font-weight: 400; }
.more { margin-top: 12px; }
.roles-scroll { overflow-x: auto; }
.roles td, .roles tbody th { padding: 8px; border-bottom: 1px solid var(--line-2); font-weight: 400; text-align: left; }
.roles tbody th { font-weight: 600; white-space: nowrap; }
.roles th:first-child { padding-left: 0; }
.res { display: inline-flex; align-items: center; gap: 5px; vertical-align: top; white-space: nowrap; }
.res.passed svg { color: var(--pass); }
.res.failed { color: var(--fail); }
.pairs { margin-top: 8px; }
.pairs > div { display: grid; grid-template-columns: 210px minmax(0, 1fr); gap: 14px; padding: 6px 0; border-bottom: 1px solid var(--line-2); }
.pairs dt { color: var(--ink-2); }
.pairs dd { overflow-wrap: anywhere; }
.pairs .note { margin-top: 2px; color: var(--ink-3); font-size: 13px; }
code { font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace; font-size: 13px; overflow-wrap: anywhere; }
.command { display: flex; align-items: center; gap: 12px; margin-top: 8px; padding: 8px 8px 8px 14px; background: var(--sunk); border-radius: 3px; }
.command code { flex: 1; }
.evidence { margin-top: 34px; }
.evidence summary { cursor: pointer; font-weight: 600; }
@media (max-width: 719px) {
  .model { padding: 8px 16px 48px; }
  .title { flex-wrap: wrap; gap: 10px; }
  .title h1 { font-size: 27px; flex-basis: 100%; }
  .numbers > div { grid-template-columns: minmax(0, 1fr) auto; gap: 2px 12px; padding: 9px 0; }
  .numbers .strip { grid-column: 1 / -1; }
  .numbers .rank { grid-column: 1 / -1; }
  .numbers dd:empty { display: none; }
  .pairs > div { grid-template-columns: 128px minmax(0, 1fr); }
  .roles { min-width: 640px; }
}
</style>
