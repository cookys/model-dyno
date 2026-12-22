<script setup lang="ts">
/** Two to five results side by side: what differs, by how much, and how far to trust it. */
import { computed, watchEffect } from 'vue'
import { RouterLink } from 'vue-router'
import { TriangleAlert } from 'lucide-vue-next'
import CompareTable from '@/components/CompareTable.vue'
import IntervalLine from '@/components/IntervalLine.vue'
import NamedText from '@/components/NamedText.vue'
import SlotBadge from '@/components/SlotBadge.vue'
import { compareRows } from '@/lib/modelCompare'
import { representativeRow } from '@/lib/modelIndex'
import { factLines, warningLines } from '@/lib/compareWords'
import { modelIndex, usePage } from '@/lib/ui'

const { lang, s, patch, linkTo, chosen, isFull, toggle } = usePage()

const comparison = computed(() => compareRows(chosen.value.map((p) => p.row), modelIndex.value.taskDomains))
const columns = computed(() => chosen.value.map((p) => ({ slot: p.slot, name: p.row.model.name })))
const facts = computed(() => factLines(comparison.value, s.value, lang.value))
const warnings = computed(() => warningLines(comparison.value, s.value))

const from = computed(() => Math.max(0, Math.floor(Math.min(1, ...comparison.value.sharedIntervals.map((i) => i.lo)) * 10) / 10))
const marks = computed(() => {
  const out: number[] = []
  for (let v = from.value; v <= 1.001; v += 0.1) out.push(Math.round(v * 10) / 10)
  return out.length > 7 ? out.filter((_, i) => i % 2 === (out.length - 1) % 2) : out
})
const at = (v: number) => `${((v - from.value) / (1 - from.value)) * 100}%`

const others = computed(() => {
  const list = modelIndex.value.models.filter((m) => !chosen.value.some((p) => p.row.model === m))
    .map((m) => representativeRow(m)!)
  return [
    { label: s.value.standing.ranked, rows: list.filter((r) => r.standing === 'ranked') },
    { label: s.value.table.unranked, rows: list.filter((r) => r.standing !== 'ranked') },
  ]
})
function add(e: Event) {
  const box = e.target as HTMLSelectElement
  const model = modelIndex.value.byId.get(box.value)
  if (model) toggle(representativeRow(model)!)
  box.value = ''
}
watchEffect(() => { document.title = `${[s.value.compare.title, columns.value.map((c) => c.name).join(', ')].filter(Boolean).join(': ')} | ${s.value.site}` })
</script>

<template>
  <div class="compare">
    <div class="top">
      <h1>{{ s.compare.title }}</h1>
      <template v-if="chosen.length">
        <select v-if="!isFull" class="ctl add" :aria-label="s.compare.addAnother" @change="add">
          <option value="">{{ s.compare.addAnother }}</option>
          <optgroup v-for="g in others" :key="g.label" :label="g.label">
            <option v-for="r in g.rows" :key="r.model.id" :value="r.model.id">{{ r.model.name }}</option>
          </optgroup>
        </select>
        <button type="button" class="ctl plain" @click="patch({ sel: [] })">{{ s.tray.clear }}</button>
      </template>
    </div>

    <div v-if="!chosen.length" class="nobody">
      <h2>{{ s.compare.empty }}</h2>
      <p class="quiet">{{ s.compare.emptyHint }}</p>
      <RouterLink :to="linkTo('/')" class="ctl solid">{{ s.compare.toExplore }}</RouterLink>
    </div>
    <template v-else>
      <p v-if="chosen.length === 1" class="need quiet">{{ s.compare.need }}</p>
      <div v-else class="first">
        <section>
          <h2>{{ s.compare.summary }}</h2>
          <ul class="facts">
            <li v-for="(f, i) in facts" :key="i"><NamedText :text="f" :columns="columns" /></li>
          </ul>
          <h2 class="care">{{ s.compare.care }}</h2>
          <ul v-if="warnings.length" class="warnings">
            <li v-for="(w, i) in warnings" :key="i"><TriangleAlert :size="16" /><NamedText :text="w" :columns="columns" /></li>
          </ul>
          <p v-else class="quiet">{{ s.compare.nothingToWarn }}</p>
        </section>

        <section class="forest">
          <h2>{{ comparison.sharedTasks ? s.compare.intervalTitle(comparison.sharedTasks) : s.compare.noTasks }}</h2>
          <div v-if="comparison.sharedTasks" class="rows num" role="table" :aria-label="s.compare.intervalTitle(comparison.sharedTasks)">
            <div v-for="(p, i) in chosen" :key="p.slot" class="row" role="row">
              <span class="who" role="rowheader"><SlotBadge :slot-index="p.slot" /><span>{{ p.row.model.name }}</span></span>
              <span class="n" role="cell"><b>{{ comparison.sharedSolved[i] }}</b>/{{ comparison.sharedTasks }}</span>
              <span class="line" role="cell" :aria-label="`95%: ${Math.round(comparison.sharedIntervals[i].lo * 100)}-${Math.round(comparison.sharedIntervals[i].hi * 100)}%`">
                <span v-for="m in marks" :key="m" class="tick" :style="{ left: at(m) }" />
                <IntervalLine big :rate="comparison.sharedSolved[i] / comparison.sharedTasks" :lo="comparison.sharedIntervals[i].lo" :hi="comparison.sharedIntervals[i].hi" :from="from" :colour="`var(--slot-${p.slot})`" />
              </span>
            </div>
            <div class="scale" aria-hidden="true"><span v-for="m in marks" :key="m" :style="{ left: at(m) }">{{ Math.round(m * 100) }}%</span></div>
          </div>
          <p v-if="comparison.sharedTasks" class="help quiet">{{ s.compare.intervalHelp }}</p>
          <p v-if="comparison.sharedTasks" class="help quiet num">{{ s.compare.allSolved(comparison.allSolved) }}{{ s.facts.comma }}{{ s.compare.noneSolved(comparison.noneSolved) }}{{ s.facts.stop }}</p>
        </section>
      </div>
      <CompareTable :comparison="comparison" />
    </template>
  </div>
</template>

<style scoped>
@reference '../style.css';
.compare { max-width: 1440px; margin: 0 auto; padding: 16px var(--gutter) 64px; }
.top { display: flex; align-items: center; gap: 10px; }
.top h1 { margin-right: auto; }
.add { width: 180px; }
.need { padding: 12px 0; }
.nobody { padding: 96px 0; text-align: center; }
.nobody p { margin: 6px 0 18px; }
.first { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 56px; margin: 14px 0 26px; }
h2 { margin-bottom: 8px; }
.care { margin-top: 20px; }
.facts li { padding: 5px 0; font-size: 15px; line-height: 1.5; }
.warnings li { display: flex; gap: 9px; padding: 4px 0; color: var(--ink-2); line-height: 1.5; }
.warnings svg { flex: none; margin-top: 3px; color: var(--ink); fill: var(--accent); }
.dark .warnings svg { color: var(--page); }
.row { display: grid; grid-template-columns: minmax(0, 190px) 52px minmax(0, 1fr); align-items: center; height: 40px; }
.who { display: flex; align-items: center; gap: 8px; min-width: 0; font-weight: 600; }
.who span:last-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.n { text-align: right; padding-right: 14px; }
.n b { font-size: 16px; font-weight: 600; }
.line, .scale { position: relative; height: 100%; margin-right: 16px; }
.tick { position: absolute; top: 0; bottom: 0; width: 1px; background: var(--line-2); }
.scale { height: 20px; margin-left: 242px; font-size: 12px; color: var(--ink-3); }
.scale span { position: absolute; transform: translateX(-50%); }
.scale span:first-child { transform: none; }
.help { margin-top: 8px; font-size: 13px; }
.help + .help { margin-top: 2px; }
@media (width < theme(--breakpoint-narrow)) {
  .compare { padding: 14px 0 64px; }
  .top, .need, .first { padding: 0 var(--gutter); }
  .first { grid-template-columns: minmax(0, 1fr); gap: 22px; margin-bottom: 16px; }
  .forest { order: -1; }
  .nobody { padding: 72px var(--gutter); }
}
@media (width < theme(--breakpoint-phone)) {
  .row { grid-template-columns: minmax(0, 1fr) auto; grid-template-rows: 22px 22px; height: auto; padding: 5px 0; }
  .line { grid-column: 1 / -1; }
  .n { padding: 0; }
  .scale { margin-left: 0; }
  .add { width: 148px; }
}
</style>
