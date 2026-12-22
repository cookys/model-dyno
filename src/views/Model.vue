<script setup lang="ts">
/** One model: its numbers, where they stand, everything that was tried, and how to repeat it. */
import { computed, ref, watch, watchEffect } from 'vue'
import { RouterLink } from 'vue-router'
import { ArrowLeft } from 'lucide-vue-next'
import ModelTableRow from '@/components/ModelTableRow.vue'
import ModelList from '@/components/ModelList.vue'
import FieldStrip from '@/components/FieldStrip.vue'
import RoleExams from '@/components/RoleExams.vue'
import SlotBadge from '@/components/SlotBadge.vue'
import { returnTo } from '@/router'
import { domainLabel } from '@/lib/domains'
import {
  fieldPosition, findModel, leadersByPass, relatedModels, representativeRow, rowOf, tasksByKind, weightsSource,
  type FieldPosition, type MeasureId, type ModelRow,
} from '@/lib/modelIndex'
import type { ColumnId } from '@/lib/pageState'
import { TABLE_SCALE_FROM, clientWords, formatMeasure, formatMonth, modelIndex, narrow, placeNoted, placeWords, setupWords, usePage } from '@/lib/ui'

const props = defineProps<{ id: string }>()
const { s, lang, router, linkTo, modelLink, slotOf, isFull, toggle } = usePage()

const model = computed(() => findModel(modelIndex.value, props.id))
// An old address named the checkpoint: show the one address the model has now.
watch(model, (m) => { if (m && m.id !== props.id) void router.replace(modelLink(m.id)) }, { immediate: true })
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

const roles = computed(() => model.value?.roles ?? [])
const examined = computed(() => roles.value.some((r) => r.exams.length > 0))
const kinds = computed(() => (row.value ? tasksByKind(row.value.result, modelIndex.value.taskDomains) : []))
const related = computed(() => (model.value ? relatedModels(modelIndex.value, model.value) : []))
const madeFrom = computed(() => (model.value?.base ? modelIndex.value.byId.get(model.value.base) ?? null : null))

const METHODS: Record<string, string> = { 'attention/flash-attn': 'flash attention', 'parallel/tensor-split': 'tensor split', 'spec-decode/mtp': 'MTP' }
/** What is on record about how this result was run. Only lines that have a value. */
const recorded = computed(() => {
  const x = row.value?.setup
  if (!x) return []
  const t = s.value
  const run = x.launch
  const sampler = run && [['temperature', run.sampler_temp], ['top-p', run.sampler_top_p], ['top-k', run.sampler_top_k], ['min-p', run.sampler_min_p]]
    .filter(([, v]) => v !== null).map((v) => v.join(' ')).join(t.facts.listComma)
  const context = run?.ctx_size ? run.ctx_size / 1024 : x.contextK
  const list: Array<[string, string | null | undefined]> = [
    [t.rows.engine, x.engine], [t.rows.quant, x.quant], [t.rows.draft, x.draft === 'none' ? t.draftNone : x.draft],
    [t.rows.thinking, x.thinking && (t.thinkingOnly[x.thinking] ?? x.thinking)], [t.rows.effort, x.effort && t.effortOnly(x.effort)],
    [t.page.context, context ? `${context}K` : null], ['KV', x.kv ?? run?.methods.find((v) => v.startsWith('kv-quant/'))?.slice(9)],
    [t.page.sampling, sampler || (x.temperature && `temperature ${x.temperature}`)],
    [t.page.template, run?.jinja ? t.page.templateOwn : null],
    [t.page.layers, run?.n_gpu_layers ? (run.n_gpu_layers >= 99 ? t.page.layersAll : String(run.n_gpu_layers)) : null],
    [t.page.split, run?.split_mode && run.split_mode !== 'none' ? run.split_mode : null],
    [t.page.options, run?.methods.filter((v) => !v.startsWith('kv-quant/')).map((v) => METHODS[v] ?? v.split('/').pop()).join(t.facts.listComma)],
    [t.rows.client, clientWords(x, t)], [t.rows.runsOn, placeNoted(x, t)],
  ]
  return list.filter((f): f is [string, string] => !!f[1])
})
const source = computed(() => (model.value && row.value ? weightsSource(model.value, row.value.setup) : null))
const repoUrl = computed(() => (source.value && /^[\w.-]+\/[\w.-]+$/.test(source.value.repo) ? `https://huggingface.co/${source.value.repo}` : null))

watchEffect(() => { document.title = `${model.value?.name ?? s.value.page.missing} | ${s.value.site}` })
</script>

<template>
  <div class="model">
    <RouterLink :to="linkTo('/')" class="back" @click.capture="returnTo('/', $event)"><ArrowLeft :size="15" />{{ s.page.back }}</RouterLink>
    <template v-if="!model || !row">
      <h1>{{ s.page.missing }}</h1>
      <p class="help"><RouterLink :to="linkTo('/', { q: '' })" class="link">{{ s.page.back }}</RouterLink></p>
    </template>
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
        <span class="num">{{ s.page.released }}{{ s.facts.colon }}{{ formatMonth(model.released) ?? s.notRecorded }}</span>
        <span class="num">{{ s.page.tested }}{{ s.facts.colon }}{{ formatMonth(model.lastTested) ?? s.notRecorded }}</span>
      </p>
      <p v-if="madeFrom || related.length" class="quiet facts">
        <span v-if="madeFrom">{{ s.page.madeFrom(madeFrom.name) }}</span>
        <span v-if="related.length" class="names">{{ s.page.related }}{{ s.facts.colon }}<template v-for="(m, i) in related" :key="m.id">{{ i ? s.facts.listComma : '' }}<RouterLink :to="modelLink(m.id)" class="link nowrap">{{ m.name }}</RouterLink></template></span>
      </p>

      <section>
        <h2>{{ row.standing === 'ranked' ? s.page.headline : s.page.headlineOther }}</h2>
        <p class="how">{{ [...setupWords(row.setup, s, 'main'), placeWords(row.setup, s)].join(s.facts.listComma) }}</p>
        <p class="quiet num">{{ basis }}</p>
        <p v-if="row.result.logCheck === 'not_checked'" class="flag">{{ s.page.copyCheck.not_checked }}{{ s.facts.stop }}{{ s.facts.space }}<span class="quiet">{{ s.page.copyCheckHelp }}</span></p>
        <dl class="numbers">
          <div v-for="n in numbers" :key="n.id">
            <dt>{{ s.measures[n.id] }}</dt>
            <dd class="num"><b v-if="n.value">{{ n.value }}</b><span v-else class="none">{{ s.notRecorded }}</span></dd>
            <dd class="strip"><FieldStrip v-if="n.position && n.position.of > 1" :position="n.position" /></dd>
            <dd class="rank quiet num">{{ rankWords(n.position) }}</dd>
          </div>
        </dl>
        <p class="quiet help">{{ s.page.positionHelp }}</p>
        <template v-if="kinds.length">
          <h3>{{ s.page.kinds }}</h3>
          <p class="quiet help">{{ s.page.kindsHelp }}</p>
          <dl class="kinds">
            <div v-for="k in kinds" :key="k.kind">
              <dt>{{ domainLabel(k.kind)[lang] }}</dt>
              <dd><span class="pips" aria-hidden="true"><span v-for="t in k.tasks" :key="t.id" :class="{ solved: t.solved }" /></span><span class="num quiet">{{ k.solved }}/{{ k.tasks.length }}</span></dd>
            </div>
          </dl>
        </template>
      </section>

      <section>
        <h2>{{ s.page.setups }} <span class="quiet num">{{ setups.length }}</span></h2>
        <p class="quiet help">{{ s.page.setupsHelp }}</p>
        <ModelList v-if="narrow" setups :rows="listed" :best="edge" :cols="COLS" />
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
        <p class="quiet help">{{ examined ? s.page.rolesHelp : s.page.noRoles }}</p>
        <RoleExams v-if="examined" :roles="roles" class="exams" />
      </section>

      <section>
        <h2>{{ s.page.run }}</h2>
        <p v-if="row.setup.place === 'cloud'" class="help">{{ row.setup.servedBy ? s.page.cloudRun(row.setup.servedBy) : s.cloudUnknown }}</p>
        <template v-else>
          <p class="quiet help">{{ row.setup.launch ? s.page.runNote : s.page.runPartly }}</p>
          <dl class="pairs"><div v-for="[k, v] in recorded" :key="k"><dt>{{ k }}</dt><dd>{{ v }}</dd></div></dl>
          <p v-if="row.setup.machineBackfilled" class="quiet help">{{ s.page.machineLater }}</p>
        </template>
      </section>

      <section>
        <h2>{{ s.page.sources }}</h2>
        <dl class="pairs">
          <div><dt>{{ s.page.maker }}</dt><dd>{{ model.maker ?? s.notRecorded }}</dd></div>
          <div><dt>{{ s.page.weightsFrom }}</dt><dd><a v-if="repoUrl" class="link" :href="repoUrl" target="_blank" rel="noreferrer">{{ source?.repo.split('/')[0] }}/<wbr /><span class="nowrap">{{ source?.repo.split('/')[1] }}</span></a><template v-else>{{ source?.repo ?? s.notRecorded }}</template><p v-if="source && !source.own" class="note">{{ s.page.otherWeights(source.quant) }}</p></dd></div>
          <div><dt>{{ s.page.licence }}</dt><dd>{{ model.licence ?? s.notRecorded }}</dd></div>
          <div><dt>{{ s.page.released }}</dt><dd class="num">{{ model.released ?? s.notRecorded }}<template v-if="model.releasedKind">{{ s.facts.listComma }}<a v-if="model.releasedSource" class="link" :href="model.releasedSource" target="_blank" rel="noreferrer">{{ s.releasedKind[model.releasedKind] }}</a><template v-else>{{ s.releasedKind[model.releasedKind] }}</template></template></dd></div>
          <div><dt>{{ s.page.tested }}</dt><dd class="num">{{ model.lastTested ?? s.notRecorded }}</dd></div>
        </dl>
      </section>

      <details class="evidence">
        <summary>{{ s.page.evidencePanel }}</summary>
        <dl class="pairs">
          <div><dt>{{ s.page.exam }}</dt><dd class="num">{{ row.result.exam.label }}<template v-if="row.result.exam.date">, {{ formatMonth(row.result.exam.date) }}</template></dd></div>
          <div v-if="numbers.some((n) => n.from)"><dt>{{ s.page.twin }}</dt><dd>{{ numbers.find((n) => n.from)!.from }}</dd></div>
          <div><dt>{{ s.page.runs }}</dt><dd class="num">{{ row.result.runs ?? s.notRecorded }}</dd></div>
          <div><dt>{{ s.page.gate }}</dt><dd>{{ row.result.gate ?? s.notRecorded }}</dd></div>
          <div v-if="row.result.logCheck"><dt>{{ s.method.checksTitle }}</dt><dd>{{ s.page.copyCheck[row.result.logCheck] }}</dd></div>
          <div v-if="row.setup.place === 'cloud'"><dt>{{ s.page.clientMachine }}</dt><dd>{{ row.setup.clientMachine ?? s.notRecorded }}</dd></div>
          <div><dt>{{ s.page.examId }}</dt><dd><code>{{ row.result.exam.version }}</code></dd></div>
          <div><dt>{{ s.page.cell }}</dt><dd><code>{{ row.result.cell.cell ?? s.notRecorded }}</code></dd></div>
        </dl>
      </details>
    </template>
  </div>
</template>

<style scoped>
@reference '../style.css';
.model { max-width: 1120px; margin: 0 auto; padding: 14px var(--gutter) 64px; }
.back { display: inline-flex; align-items: center; gap: 5px; height: var(--tap); color: var(--ink-2); font-size: 13.5px; }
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
.scale { position: absolute; left: 88px; right: 8px; bottom: 6px; display: flex; justify-content: space-between; color: var(--ink-3); font-size: 11px; font-weight: 400; }
.more { margin-top: 12px; }
h3 { margin-top: 22px; font-size: 15px; }
.flag { margin-top: 6px; font-weight: 600; }
.flag .quiet { font-weight: 400; }
.kinds { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 0 36px; margin-top: 8px; }
.kinds > div { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 12px; padding: 5px 0; border-bottom: 1px solid var(--line-2); }
.kinds dt { color: var(--ink-2); }
.kinds dd { display: flex; align-items: center; gap: 10px; }
.kinds .num { min-width: 28px; text-align: right; }
.pips { display: inline-flex; gap: 3px; }
.pips span { width: 11px; height: 11px; border: 1px solid var(--mark); border-radius: 2px; }
.pips .solved { background: var(--mark); }
.exams { margin-top: 10px; }
.pairs { margin-top: 8px; }
.pairs > div { display: grid; grid-template-columns: 210px minmax(0, 1fr); gap: 14px; padding: 6px 0; border-bottom: 1px solid var(--line-2); }
.pairs dt { color: var(--ink-2); }
.pairs dd { overflow-wrap: anywhere; }
.pairs .note { margin-top: 2px; color: var(--ink-3); font-size: 13px; }
code { font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace; font-size: 13px; overflow-wrap: anywhere; }
.evidence { margin-top: 34px; }
.evidence summary { cursor: pointer; font-weight: 600; }
@media (width < theme(--breakpoint-phone)), (pointer: coarse) {
  .facts:has(.names) { margin-block: -7px -15px; }
  .pairs .link { display: inline-block; padding: 12px 0; margin: -12px 0 0; }
}
@media (width < theme(--breakpoint-narrow)) {
  .numbers > div { grid-template-columns: 170px 96px minmax(0, 1fr) 210px; }
}
@media (width < theme(--breakpoint-phone)) {
  .model { padding-top: 4px; }
  .back { font-size: 14.5px; }
  .title { flex-wrap: wrap; gap: 8px; }
  .title h1 { font-size: 27px; flex-basis: 100%; }
  .facts { font-size: 14px; }
  .numbers > div { grid-template-columns: minmax(0, 1fr) auto; gap: 2px 12px; padding: 9px 0; }
  .numbers .strip { grid-column: 1 / -1; }
  .numbers .rank { grid-column: 1 / -1; }
  .numbers dd:empty { display: none; }
  /* The pass rate is what this page is opened for. */
  .numbers > :first-child dt { align-self: end; padding-bottom: 6px; color: var(--ink); font-size: 16px; font-weight: 600; }
  .numbers > :first-child b { font-size: 40px; line-height: 1.1; letter-spacing: -.02em; }
  .pairs > div { grid-template-columns: 112px minmax(0, 1fr); gap: 12px; }
  .kinds { grid-template-columns: 1fr; }
}
</style>
