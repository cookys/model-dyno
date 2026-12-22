<script setup lang="ts">
/** Measures in rows, models in columns. The best value of a row is marked; a gap inside the noise is a tie. */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { Check, X } from 'lucide-vue-next'
import SlotBadge from './SlotBadge.vue'
import { GROUPS, type CompareCell, type CompareRow, type Comparison, type GroupId, type KindRow } from '@/lib/modelCompare'
import { ROLES, representativeRow, rowOf, type MatrixRole, type MeasureId, type ModelRow, type Standing } from '@/lib/modelIndex'
import { pickedFor, replacePicked } from '@/lib/nextState'
import { domainLabel } from '@/lib/domainBreakdown'
import { clientWords, formatMeasure, placeNoted, placeShort, setupWords, usePage } from '@/lib/nextUi'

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
  if (r.group === 'roles') return s.value.roles[r.id as MatrixRole]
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
const roleWord = (c: CompareCell) => s.value.roleState[c.role ?? 'untested']
const isRole = (id: string) => (ROLES as readonly string[]).includes(id)
</script>

<template>
  <div class="scroll" tabindex="0" role="region" :aria-label="s.compare.title">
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
              <RouterLink :to="modelLink(p.row.model.id)" class="name">{{ p.row.model.name }}</RouterLink>
              <button type="button" class="x" :aria-label="s.tray.remove(p.row.model.name)" @click="dropSlot(p.slot)"><X :size="15" /></button>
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
          <td v-for="p in chosen" :key="p.slot"><SlotBadge small :slot-index="p.slot" /></td>
        </tr>
        <tr v-for="r in g.rows" :key="r.id" :class="`r-${r.group}`">
          <th scope="row">{{ label(r) }}</th>
          <td v-for="(c, i) in r.cells" :key="i" class="num">
            <template v-if="r.group === 'kinds'">
              <span class="pips" aria-hidden="true"><span v-for="(t, j) in pips(kindOf.get(r.id)!, i)" :key="j" :class="{ solved: t.solved }" :style="t.only ? { background: `var(--slot-${chosen[i].slot})`, borderColor: `var(--slot-${chosen[i].slot})` } : undefined" /></span>
              <span class="of">{{ c.count!.solved }}/{{ c.count!.of }}</span>
            </template>
            <span v-else-if="isRole(r.id)" class="role" :class="c.role"><Check v-if="c.role === 'passed'" :size="15" :stroke-width="2.6" /><X v-else-if="c.role === 'failed'" :size="15" :stroke-width="2.6" />{{ roleWord(c) }}</span>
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
.role { display: inline-flex; align-items: center; gap: 5px; }
.role.passed svg { color: var(--pass); }
.role.failed { color: var(--fail); }
.role.untested { color: var(--ink-3); }
.pips { display: inline-flex; flex-wrap: wrap; gap: 3px; margin-right: 9px; vertical-align: -1px; }
.pips span { width: 11px; height: 11px; border: 1px solid var(--mark); border-radius: 2px; }
.pips .solved { background: var(--mark); }
.of { color: var(--ink-2); white-space: nowrap; }
.note td { border: 0; font-size: 12.5px; }
.empty { margin-top: 18px; font-size: 13px; }
@media (max-width: 1019px) {
  .scroll { overflow-x: auto; }
  table { width: max(100%, calc(116px + var(--n) * 156px)); }
  thead td, thead th { position: relative; }
  .corner { width: 116px; }
  .corner, tbody th { position: sticky; left: 0; z-index: 5; background: var(--page); padding-left: 16px; padding-right: 10px; box-shadow: 1px 0 0 var(--line); }
  thead th, tbody td { padding-left: 10px; padding-right: 10px; }
  .bar { left: 10px; right: 10px; }
  .diff { align-items: flex-start; font-size: 13px; line-height: 1.3; }
  .name { font-size: 15.5px; overflow-wrap: anywhere; }
  .head { align-items: flex-start; }
  .setup { height: 36px; }
  .note td { padding-left: 16px; }
  .note td span { display: block; position: sticky; left: 16px; width: calc(100vw - 32px); }
  tbody th { font-size: 13.5px; }
  .group h2 { font-size: 16px; }
  .empty { padding: 0 16px; }
}
</style>
