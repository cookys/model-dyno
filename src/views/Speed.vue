<script setup lang="ts">
/** Speeds by machine: while solving the exam tasks, then in tests without a task. */
import { computed, watchEffect } from 'vue'
import { RouterLink } from 'vue-router'
import Fold from '@/components/Fold.vue'
import JumpList from '@/components/JumpList.vue'
import WordList from '@/components/WordList.vue'
import { examSpeeds, loadTests, shortTests, withoutExamSpeed, type ExamMachine, type MachineTests } from '@/lib/speed'
import { feed } from '@/lib/store'
import { basisWords, folds, formatMeasure, modelIndex, narrow, placeNoted, setupWords, usePage } from '@/lib/ui'

const { s, modelLink } = usePage()
const t = computed(() => s.value.speed)
const load = computed(() => loadTests(feed.value?.concurrencyRecords ?? [], modelIndex.value, feed.value?.machines ?? []))
const short = computed(() => shortTests(feed.value?.records ?? [], modelIndex.value, feed.value?.machines ?? []))
const exams = computed(() => ([
  { id: 'exam', place: 'local', title: t.value.examTitle, help: t.value.examHelp },
  { id: 'cloud', place: 'cloud', title: t.value.cloudTitle, help: t.value.cloudHelp },
] as const).map((x) => ({ ...x, machines: examSpeeds(modelIndex.value, x.place), without: withoutExamSpeed(modelIndex.value, x.place) })).filter((x) => x.machines.length))
const sections = computed(() => [
  ...exams.value.map((x) => ({ id: x.id, label: x.title, on: true })),
  { id: 'long', label: t.value.loadTitle, on: load.value.length },
  { id: 'short', label: t.value.shortTitle, on: short.value.length },
].filter((x) => x.on))

/** The cloud services are one long list: in little room it starts with its head. */
const FIRST = 10
const cut = (place: string, rows: ExamMachine['rows']) => place === 'cloud' && narrow.value && !folds.get('cloud-all') && rows.length > FIRST
/** Between commas a name stays on one line, hyphens included. */
const names = (list: string[]) => list.map((n) => n.replace(/-/g, '-\u2060')).join(s.value.facts.listComma)
const setupOf = ({ setup }: ExamMachine['rows'][number]) => {
  const words = [...setupWords(setup, s.value), ...(setup.place === 'cloud' ? [placeNoted(setup, s.value)] : [])]
  return words.length ? words : [s.value.notRecorded]
}
const about = (m: MachineTests<unknown>) => [m.os, m.memoryGb && t.value.memory(m.memoryGb, m.shared)].filter(Boolean).join(s.value.facts.listComma)
const speed = (v: number | null) => (v === null ? null : v < 10 ? v.toFixed(1) : Math.round(v).toLocaleString('en-US'))
const context = (k: number | null) => (k === null ? null : `${k < 10 ? k.toFixed(1) : Math.round(k)}K`)
watchEffect(() => { document.title = `${t.value.title} | ${s.value.site}` })
</script>

<template>
  <div class="speed">
    <h1>{{ t.title }}</h1>
    <p class="quiet">{{ t.intro }}</p>
    <JumpList :items="sections" :label="t.title" />

    <section v-for="x in exams" :id="x.id" :key="x.id" tabindex="-1">
      <h2>{{ x.title }}</h2>
      <p class="quiet help">{{ x.help }}</p>
      <Fold v-for="(m, i) in x.machines" :id="`${x.id}-${i}`" :key="m.key" :open="i === 0" :bare="x.place === 'cloud'" :size="t.rows(m.rows.length)">
        <template #title>{{ placeNoted(m.setup, s) }}</template>
        <table class="num">
          <colgroup><col style="width: 27%" /><col style="width: 34%" /><col style="width: 12%" /><col style="width: 11%" /><col style="width: 16%" /></colgroup>
          <thead><tr><th scope="col">{{ t.model }}</th><th scope="col">{{ t.setup }}</th><th scope="col" class="r">{{ s.columns.solved }}</th><th scope="col" class="r">{{ s.columns.toks }}</th><th scope="col" class="r">{{ t.solvedTasks }}</th></tr></thead>
          <tbody>
            <tr v-for="r in cut(x.place, m.rows) ? m.rows.slice(0, FIRST) : m.rows" :key="r.model.id" :class="{ off: r.standing !== 'ranked' }">
              <th scope="row"><RouterLink :to="modelLink(r.model.id)" class="name">{{ r.model.name }}</RouterLink></th>
              <td class="engine"><WordList :words="setupOf(r)" :comma="s.facts.listComma" /></td>
              <td v-for="c in (['solved', 'toks'] as const)" :key="c" class="r" :data-label="s.columns[c]" :title="r.readings[c].from ? s.compare.from(r.readings[c].from!) : undefined">
                <span v-if="r.readings[c].value === null" class="none">{{ s.notRecorded }}</span>
                <b v-else>{{ formatMeasure(c, r.readings[c].value) }}</b>
              </td>
              <td class="r" :data-label="t.solvedTasks">{{ basisWords(r, s) }}</td>
            </tr>
          </tbody>
        </table>
        <button v-if="cut(x.place, m.rows)" type="button" class="ctl more" @click="folds.set('cloud-all', true)">{{ t.showAll(m.rows.length) }}</button>
        <p v-if="m.workedOut.length" class="quiet note">{{ m.workedOut.length === m.rows.length ? s.page.machineLater : t.machineLater(names(m.workedOut)) }}</p>
      </Fold>
      <p v-if="x.without.length" class="quiet note">{{ t.noSpeed(names(x.without)) }}</p>
    </section>

    <section v-if="load.length" id="long" tabindex="-1">
      <h2>{{ t.loadTitle }}</h2>
      <p class="quiet help">{{ t.loadHelp }}</p>
      <Fold v-for="(m, i) in load" :id="`long-${i}`" :key="m.key" :open="i === 0" :size="t.rows(m.rows.length)">
        <template #title>{{ m.name }} <span class="quiet">{{ about(m) }}</span></template>
        <table class="num">
          <colgroup><col style="width: 26%" /><col style="width: 19%" /><col style="width: 10%" /><col style="width: 10%" /><col style="width: 12%" /><col style="width: 12%" /><col style="width: 11%" /></colgroup>
          <thead><tr><th scope="col">{{ t.model }}</th><th scope="col">{{ t.engine }}</th><th scope="col" class="r">{{ t.context }}</th><th scope="col" class="r">{{ t.streams }}</th><th scope="col" class="r">{{ t.total }}</th><th scope="col" class="r">{{ t.each }}</th><th scope="col" class="r">{{ t.first }}</th></tr></thead>
          <tbody>
            <tr v-for="(r, i) in m.rows" :key="i">
              <th scope="row"><RouterLink v-if="r.modelId" :to="modelLink(r.modelId)" class="name">{{ r.model }}</RouterLink><template v-else>{{ r.model }}</template></th>
              <td class="engine">{{ r.engine ?? s.notRecorded }}</td>
              <td class="r" :data-label="t.context"><template v-if="r.contextK !== null">{{ context(r.contextK) }}</template><span v-else class="none">{{ s.notRecorded }}</span></td>
              <td class="r" :data-label="t.streams">{{ r.streams }}</td>
              <td class="r" :data-label="t.total"><b>{{ speed(r.total) }}</b> <span class="unit">tok/s</span></td>
              <td class="r" :data-label="t.each"><template v-if="r.perStream !== null">{{ speed(r.perStream) }} <span class="unit">tok/s</span></template><span v-else class="none">{{ s.notRecorded }}</span></td>
              <td class="r" :data-label="t.first"><template v-if="r.firstTokenS !== null">{{ r.firstTokenS.toFixed(1) }} <span class="unit">s</span></template><span v-else class="none">{{ s.notRecorded }}</span></td>
            </tr>
          </tbody>
        </table>
      </Fold>
    </section>

    <section v-if="short.length" id="short" tabindex="-1">
      <h2>{{ t.shortTitle }}</h2>
      <p class="quiet help">{{ t.shortHelp }}</p>
      <Fold v-for="(m, i) in short" :id="`short-${i}`" :key="m.key" :open="i === 0" :size="t.rows(m.rows.length)">
        <template #title>{{ m.name }} <span class="quiet">{{ about(m) }}</span></template>
        <table class="num two">
          <colgroup><col style="width: 30%" /><col style="width: 20%" /><col style="width: 24%" /><col style="width: 13%" /><col style="width: 13%" /></colgroup>
          <thead><tr><th scope="col">{{ t.model }}</th><th scope="col">{{ t.quant }}</th><th scope="col">{{ t.engine }}</th><th scope="col" class="r">{{ t.reads }}</th><th scope="col" class="r">{{ t.writes }}</th></tr></thead>
          <tbody>
            <tr v-for="(r, i) in m.rows" :key="i">
              <th scope="row"><RouterLink v-if="r.modelId" :to="modelLink(r.modelId)" class="name">{{ r.model }}</RouterLink><template v-else>{{ r.model }}</template></th>
              <td :data-label="t.quant"><template v-if="r.quant">{{ r.quant }}</template><span v-else class="none">{{ s.notRecorded }}</span></td>
              <td :data-label="t.engine">{{ [r.engine ?? s.notRecorded, r.draft].filter(Boolean).join(s.facts.listComma) }}</td>
              <td class="r" :data-label="t.reads"><template v-if="r.prompt !== null">{{ speed(r.prompt) }} <span class="unit">tok/s</span></template><span v-else class="none">{{ s.notRecorded }}</span></td>
              <td class="r" :data-label="t.writes"><b>{{ speed(r.output) }}</b> <span class="unit">tok/s</span></td>
            </tr>
          </tbody>
        </table>
      </Fold>
    </section>
  </div>
</template>

<style scoped>
@reference '../style.css';
.speed { max-width: 1120px; margin: 0 auto; padding: 18px var(--gutter) 64px; }
section { margin-top: 32px; scroll-margin-top: calc(var(--stick) + 12px); }
section:focus { outline: none; }
.help { margin-top: 2px; font-size: 13.5px; }
table { width: 100%; table-layout: fixed; border-collapse: separate; border-spacing: 0; font-size: 13.5px; }
th, td { padding: 6px 14px 6px 0; border-bottom: 1px solid var(--line-2); text-align: left; vertical-align: top; font-weight: 400; overflow-wrap: anywhere; }
thead th { border-bottom-color: var(--ink); color: var(--ink-2); font-size: 13px; font-weight: 500; }
tbody th { font-weight: 600; font-size: 14px; }
@media (pointer: coarse) { tbody th, tbody td { height: 45px; padding-top: 12px; } }
tbody th { position: relative; }
.name::after { content: ''; position: absolute; inset: 0; }
.name:hover { text-decoration: underline; text-underline-offset: 3px; }
.r { padding-right: 0; text-align: right; }
.off b { font-weight: 400; }
.off th { font-weight: 500; }
.off td { color: var(--ink-2); }
.note { margin-top: 6px; font-size: 13px; }
.more { margin-top: 14px; }
.unit { color: var(--ink-3); font-size: 12px; }
@media (width < theme(--breakpoint-narrow)) { .help { margin-bottom: 4px; } }
@media (width < theme(--breakpoint-phone)) {
  .more { width: 100%; justify-content: center; }
  table, tbody { display: block; }
  thead, colgroup { display: none; }
  tr { position: relative; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 2px 14px; padding: 9px 0; border-bottom: 1px solid var(--line-2); }
  tr:has(.name:active) { background: var(--hover); }
  .two tr { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  tbody th { position: static; grid-column: 1 / -1; font-size: 16px; }
  .engine { grid-column: 1 / -1; }
  tbody th, tbody td, .r { height: auto; padding: 0; border: 0; text-align: left; }
  td[data-label]::before { content: attr(data-label); display: block; color: var(--ink-3); font-size: 12px; }
}
</style>
