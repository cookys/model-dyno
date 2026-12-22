<script setup lang="ts">
/** Measures in rows, models in columns. The best value of a row is marked; a gap inside the noise is a tie. */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { X } from 'lucide-vue-next'
import RoleCell from './RoleCell.vue'
import SlotBadge from './SlotBadge.vue'
import { GROUPS, type CompareCell, type CompareRow, type Comparison, type GroupId, type KindRow } from '@/lib/modelCompare'
import { representativeRow, rowOf, type Role, type MeasureId, type ModelRow, type Standing } from '@/lib/modelIndex'
import { pickedFor, replacePicked } from '@/lib/pageState'
import { domainLabel } from '@/lib/domains'
import { clientWords, formatMeasure, placeNoted, placeShort, setupWords, usePage } from '@/lib/ui'

const props = defineProps<{ comparison: Comparison }>()
const { state, lang, s, patch, modelLink, chosen, dropSlot } = usePage()

const kindOf = computed(() => new Map(props.comparison.kinds.map((k) => [k.domain, k])))
/** Only of interest when some result is not an ordinary full run. */
const known = computed(() => props.comparison.rows.filter((r) => r.id !== 'standing' || r.cells.some((c) => c.text !== 'ranked')))
const empty = computed(() => known.value.filter((r) => r.empty))
const same = computed(() => known.value.filter((r) => !r.empty && !r.differs))
const groups = computed(() => GROUPS.map((id) => ({
  id,
  rows: known.value.filter((r) => r.group === id && !r.empty && (!state.value.diff || r.differs)),
})).filter((g) => g.rows.length))

const label = (r: CompareRow): string => {
  if (r.group === 'roles') return s.value.roles[r.id as Role]
  if (r.group === 'kinds') return domainLabel(r.id)[lang.value]
  return r.id === 'shared' ? s.value.compare.sharedRow(props.comparison.sharedTasks) : s.value.rows[r.id]
}
const PLOTTED = new Set(['solved', 'toks', 'minutes', 'cost', 'tokens', 'weights'])
const width = (r: CompareRow, c: CompareCell) => `${Math.max(1.5, (c.value! / Math.max(...r.cells.map((x) => x.value ?? 0))) * 100)}%`
const figure = (r: CompareRow, c: CompareCell) => {
  if (r.id === 'pickedFrom') return String(c.value)
  const v = formatMeasure(r.id as MeasureId | 'minutes', c.value)
  return r.id === 'minutes' ? `${v} ${s.value.minUnit}` : v
}
function words(r: CompareRow, c: CompareCell, col: ModelRow): string | null {
  const t = s.value
  switch (r.id) {
    case 'standing': return t.standing[c.text as Standing]
    case 'runsOn': return placeNoted(col.setup, t)
    case 'place': return t.place[col.setup.place]
    case 'billing': return c.text && (t.billing[c.text] ?? c.text)
    case 'thinking': return c.text && (t.thinkingOnly[c.text] ?? c.text)
    case 'draft': return c.text === 'none' ? t.draftNone : c.text
    case 'effort': return c.text && t.effortOnly(c.text)
    case 'client': return clientWords(col.setup, t)
    default: return c.text
  }
}
/** Hidden from the difference view, and said so. */
const pips = (k: KindRow, column: number) => k.tasks.map((who) => ({ solved: who[column], only: who[column] && who.filter(Boolean).length === 1 }))
const note = (g: GroupId) => s.value.groupNote[g]

const options = (m: ModelRow['model'], slot: number) => {
  const usual = representativeRow(m)!.setup
  return m.setups.map((x) => {
    const r = rowOf(m, x)
    const other = chosen.value.some((p) => p.slot !== slot && p.row.setup === x)
    return {
      code: x.code,
      off: other,
      text: `${r.result.passed}/${r.result.graded}${x === usual ? ` ${s.value.compare.usual}` : ''}${s.value.facts.colon}${[...setupWords(x, s.value, 'full'), placeShort(x, s.value)].join(s.value.facts.listComma)}`,
    }
  })
}
function show(slot: number, row: ModelRow, e: Event) {
  const setup = row.model.setups.find((x) => x.code === (e.target as HTMLSelectElement).value)
  if (setup) void patch({ sel: replacePicked(state.value.sel, slot, pickedFor(row.model, setup)) }, true)
}
</script>

<template>
  <div class="scroll" :class="{ many: chosen.length > 3, most: chosen.length > 4 }" tabindex="0" role="region" :aria-label="s.compare.title">
    <table :style="{ '--n': chosen.length }">
      <thead>
        <tr>
          <td class="corner">
            <label class="diff"><input type="checkbox" role="switch" :checked="state.diff" @change="patch({ diff: !state.diff }, true)" />{{ s.compare.onlyDiff }}</label>
            <span v-if="state.diff && same.length" class="quiet hid">{{ s.compare.hidden(same.length) }}</span>
          </td>
          <th v-for="p in chosen" :key="p.slot" scope="col">
            <span class="bar" :style="{ background: `var(--slot-${p.slot})` }" />
            <span class="head">
              <SlotBadge :slot-index="p.slot" />
              <RouterLink :to="modelLink(p.row.model.id)" class="name reach">{{ p.row.model.name }}</RouterLink>
              <button type="button" class="x reach" :aria-label="s.tray.remove(p.row.model.name)" @click="dropSlot(p.slot)"><X :size="15" /></button>
            </span>
            <select v-if="p.row.model.setups.length > 1" class="ctl setup" :aria-label="`${p.row.model.name}: ${s.compare.setup}`" :value="p.row.setup.code" @change="show(p.slot, p.row, $event)">
              <option v-for="o in options(p.row.model, p.slot)" :key="o.code" :value="o.code" :disabled="o.off">{{ o.text }}</option>
            </select>
            <span v-else class="only quiet">{{ setupWords(p.row.setup, s).join(s.facts.listComma) || s.notRecorded }}</span>
          </th>
        </tr>
      </thead>
      <tbody v-for="g in groups" :key="g.id">
        <tr class="group">
          <th scope="rowgroup"><h2>{{ s.groups[g.id] }}</h2></th>
          <td v-for="p in chosen" :key="p.slot"><SlotBadge small :slot-index="p.slot" /><span class="nick" aria-hidden="true">{{ p.row.model.name }}</span></td>
        </tr>
        <tr v-for="r in g.rows" :key="r.id" :class="`r-${r.group}`">
          <th scope="row">{{ label(r) }}</th>
          <td v-for="(c, i) in r.cells" :key="i" class="num">
            <template v-if="r.group === 'kinds'">
              <span class="pips" aria-hidden="true"><span v-for="(t, j) in pips(kindOf.get(r.id)!, i)" :key="j" :class="{ solved: t.solved }" :style="t.only ? { background: `var(--slot-${chosen[i].slot})`, borderColor: `var(--slot-${chosen[i].slot})` } : undefined" /></span>
              <span class="of">{{ c.count!.solved }}/{{ c.count!.of }}</span>
            </template>
            <RoleCell v-else-if="r.group === 'roles'" :standing="chosen[i].row.model.roles.find((x) => x.role === r.id)!" />
            <template v-else-if="c.count">
              <span class="fig big">{{ formatMeasure('pass', c.value) }}</span> <span class="quiet">{{ c.count.solved }}/{{ c.count.of }}</span>
            </template>
            <template v-else-if="c.value !== null">
              <span class="fig" :class="{ big: PLOTTED.has(r.id) }">{{ figure(r, c) }}</span>
            </template>
            <template v-else-if="words(r, c, chosen[i].row)">{{ words(r, c, chosen[i].row) }}</template>
            <span v-else class="none">{{ s.notRecorded }}</span>

            <span v-if="c.mark && r.group !== 'kinds'" class="mark" :class="c.mark">{{ s.compare[c.mark] }}</span>
            <span v-if="PLOTTED.has(r.id) && c.value !== null" class="track" aria-hidden="true"><span :style="{ width: width(r, c), background: `var(--slot-${chosen[i].slot})` }" /></span>
            <span v-if="c.reading?.from" class="from quiet">{{ s.compare.from(c.reading.from) }}</span>
          </td>
        </tr>
        <tr v-if="note(g.id) || g.id === 'kinds'" class="note">
          <td :colspan="chosen.length + 1" class="quiet"><span>{{ g.id === 'kinds' ? `${s.compare.pips} ` : '' }}{{ note(g.id) }}</span></td>
        </tr>
      </tbody>
    </table>
  </div>
  <p v-if="empty.length" class="empty quiet">{{ s.compare.emptyRows(empty.map(label).join(s.facts.listComma)) }}</p>
</template>

<style scoped>
@reference '../style.css';
.scroll { overflow-x: visible; }
table { width: 100%; table-layout: fixed; border-collapse: separate; border-spacing: 0; }
thead td, thead th { position: sticky; top: 0; z-index: 4; background: var(--page); border-bottom: 1px solid var(--ink); vertical-align: bottom; padding: 14px 16px 10px 0; text-align: left; font-weight: 400; }
thead th { vertical-align: top; }
.corner { width: 220px; }
.bar { position: absolute; left: 0; right: 16px; top: 0; height: 4px; }
.head { display: flex; align-items: center; gap: 8px; }
.name { flex: 1; min-width: 0; font-size: 17px; font-weight: 600; line-height: 1.25; }
.name:hover { text-decoration: underline; text-underline-offset: 3px; }
.x { flex: none; padding: 5px; color: var(--ink-3); }
.x:hover { color: var(--ink); }
.setup { width: 100%; margin-top: 7px; height: 28px; font-size: 13px; padding-left: 7px; }
.only { display: block; margin-top: 7px; height: 28px; line-height: 28px; font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nick { display: none; }
.diff { display: flex; align-items: center; gap: 8px; font-size: 14px; cursor: pointer; }
.diff input { width: 16px; height: 16px; accent-color: var(--ink); }
.hid { display: block; margin-top: 4px; font-size: 12.5px; }

tbody th, tbody td { padding: 7px 16px 7px 0; border-bottom: 1px solid var(--line-2); text-align: left; vertical-align: top; font-weight: 400; }
tbody th { color: var(--ink-2); }
.group th, .group td { padding-top: 26px; padding-bottom: 6px; border-bottom-color: var(--line); vertical-align: bottom; color: var(--ink); }
tbody tr:not(.group):not(.note):hover > * { background: var(--hover); }
.fig { font-weight: 500; }
.big { font-size: 16px; font-weight: 600; }
.mark { display: inline-block; margin-left: 8px; padding: 0 6px; border-radius: 2px; font-size: 12px; line-height: 18px; vertical-align: 1px; }
.mark.best { background: var(--accent); color: var(--accent-ink); font-weight: 600; }
.mark.tie { box-shadow: inset 0 0 0 1px var(--mark); color: var(--ink-2); }
.track { display: block; height: 5px; margin-top: 4px; max-width: 260px; }
.track span { display: block; height: 100%; }
.from { display: block; margin-top: 3px; font-size: 12px; }
.pips { display: inline-flex; flex-wrap: wrap; gap: 3px; margin-right: 9px; vertical-align: -1px; }
.pips span { width: 11px; height: 11px; border: 1px solid var(--mark); border-radius: 2px; }
.pips .solved { background: var(--mark); }
.of { color: var(--ink-2); white-space: nowrap; }
.note td { border: 0; font-size: 12.5px; }
.empty { margin-top: 18px; font-size: 13px; }
@media (width < theme(--breakpoint-phone)), (pointer: coarse) {
  .diff { min-height: 44px; font-size: 15px; }
  .diff input { width: 20px; height: 20px; }
  .setup { position: relative; height: 44px; margin-top: 11px; }
}
@media (width < theme(--breakpoint-narrow)) {
  .corner { width: 132px; }
  .corner, tbody th { padding-left: var(--gutter); padding-right: 10px; }
  thead th, tbody td { padding-left: 10px; padding-right: 10px; }
  .bar { left: 10px; right: 10px; }
  :is(thead th, tbody td):last-child { padding-right: var(--gutter); }
  thead th:last-child .bar { right: var(--gutter); }
  .name { font-size: 16px; overflow-wrap: anywhere; }
  .note td { padding-left: var(--gutter); }
  .empty { padding: 0 var(--gutter); }
  /* Five models do not fit: the table moves sideways and the labels stay. */
  .most { position: relative; overflow-x: auto; }
  .most table { width: max(100%, calc(132px + var(--n) * 156px)); }
  .most :is(thead td, thead th) { position: relative; }
  .most :is(.corner, tbody th) { position: sticky; left: 0; z-index: 5; background: var(--page); box-shadow: 1px 0 0 var(--line); }
  .note td span { display: block; position: sticky; left: var(--gutter); max-width: calc(100vw - 2 * var(--gutter)); }
}
@media (width < theme(--breakpoint-phone)) {
  /* Each measure on a line of its own, the models side by side under it. */
  table, thead, tbody { display: block; width: auto; }
  .most table { width: auto; }
  tr { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 1px 14px; padding: 8px var(--gutter); border-bottom: 1px solid var(--line-2); }
  tbody tr:not(.group):not(.note):hover > * { background: none; }
  thead tr { padding-block: 0 12px; border-bottom-color: var(--ink); }
  .corner, thead td, thead th, :is(thead th, tbody td):last-child, .most :is(thead td, thead th, .corner), tbody th, tbody td, .note td { position: static; width: auto; padding: 0; border: 0; box-shadow: none; }
  thead th, thead th:last-child, .most thead th { position: relative; padding-top: 4px; }
  .corner, tbody th, .note td { grid-column: 1 / -1; }
  .diff { white-space: nowrap; }
  .corner { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 6px; }
  .hid { margin: 0; text-align: right; }
  .bar, thead th:last-child .bar { left: 0; right: 0; }
  .head { flex-wrap: wrap; gap: 0; min-height: 0; }
  .name { order: 1; flex: 0 0 100%; }
  .head .name { display: flex; align-items: center; min-height: 44px; }
  .x { height: 44px; margin: 0 0 0 auto; }
  .head > :first-child { margin-top: 6px; }
  .setup { margin-top: 0; }
  .only { height: auto; line-height: 1.35; white-space: normal; }
  tbody th { font-size: 13.5px; }
  /* Which column is whose stays readable all the way down. */
  .group { position: sticky; top: 0; z-index: 4; margin-top: 14px; padding-block: 10px 6px; background: var(--page); border-bottom-color: var(--line); }
  .group th, .group td { padding: 0; }
  .group th h2 { margin-bottom: 2px; font-size: 17px; }
  .group td { display: flex; align-items: center; gap: 6px; min-width: 0; }
  .nick { display: block; overflow: hidden; font-size: 13.5px; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
  .note { border: 0; }
  .pips { margin-right: 6px; }
  .many { position: relative; overflow-x: auto; }
  .many tr { width: calc(var(--n) * 140px + 2 * var(--gutter)); }
  .many :is(.corner, tbody th) > * { position: sticky; left: var(--gutter); }
  .many .corner { justify-content: flex-start; }
  .many tbody th, .most :is(.corner, tbody th) { left: var(--gutter); box-shadow: none; }
  .many tbody th { position: sticky; width: max-content; }
}
</style>
