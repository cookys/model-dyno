<script setup lang="ts">
/** One table line: a model's best result, or one of its other setups. */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { ChevronDown } from 'lucide-vue-next'
import PickButton from './PickButton.vue'
import SlotBadge from './SlotBadge.vue'
import RoleMarks from './RoleMarks.vue'
import IntervalLine from './IntervalLine.vue'
import WordList from './WordList.vue'
import type { MeasureId, ModelRow, RoleState } from '@/lib/modelIndex'
import type { ColumnId } from '@/lib/pageState'
import { TABLE_SCALE_FROM, formatMeasure, formatMonth, placeNoted, placeShort, setupWords, usePage } from '@/lib/ui'

const props = defineProps<{
  row: ModelRow
  /** True for a setup listed under its opened model. */
  sub: boolean
  open: boolean
  hot: boolean
  cols: ColumnId[]
  /** Low end of the best result in the list. */
  edge: number | null
  /** Largest value per measure, for the bars. */
  top: Partial<Record<ColumnId, number>>
}>()
const emit = defineEmits<{ toggle: [] }>()
const { s, modelLink, slotOf, slotOfModel } = usePage()

const ranked = computed(() => props.row.standing === 'ranked')
const slot = computed(() => slotOf(props.row))
/** Another setup of this model is selected. */
const kinSlot = computed(() => (slot.value === null && !props.sub ? slotOfModel.value.get(props.row.model.id) ?? null : null))
const how = computed(() => {
  const words = setupWords(props.row.setup, s.value, props.sub ? 'full' : 'short')
  if (!props.cols.includes('solved') && !props.cols.includes('toks')) words.push(placeShort(props.row.setup, s.value))
  return words.length ? words : [s.value.notRecorded]
})
const basis = computed(() => {
  const { result, standing } = props.row
  const label = ranked.value || standing === 'otherExam' ? result.exam.label : s.value.standing[standing]
  return `${result.passed}/${result.graded}, ${label}`
})
const taken = computed(() => props.row.model.roles.filter((x) => x.state !== 'untested').length)
const tally = computed(() => {
  const n = (state: RoleState) => props.row.model.roles.filter((r) => r.state === state).length
  return s.value.roleTally(n('passed'), n('mixed'), n('failed'))
})
const speedAt = computed(() => (props.cols.includes('solved') ? 'solved' : 'toks'))
const isBar = (c: ColumnId): c is Extract<ColumnId, MeasureId> => c !== 'pass' && c !== 'roles' && c !== 'tested' && c !== 'released'
const bar = (c: ColumnId, v: number) => `${Math.max(2, Math.min(1, v / (props.top[c] || v || 1)) * 100)}%`
</script>

<template>
  <tr :class="{ hot, sub, off: !ranked }">
    <td class="c-pick"><PickButton :row="row" /></td>
    <th scope="row" class="c-model">
      <span v-if="!sub" class="line">
        <RouterLink :to="modelLink(row.model.id)" class="name">{{ row.model.name }}</RouterLink>
        <SlotBadge v-if="kinSlot !== null" small hollow :slot-index="kinSlot" :title="s.table.otherSetup" />
        <button v-if="row.model.setups.length > 1" type="button" class="open num" :aria-expanded="open" :aria-label="s.table.openSetups(row.model.name)" :title="row.pickedFrom > 1 ? s.table.bestOf(row.pickedFrom) : undefined" @click="emit('toggle')">
          {{ row.model.name.length > 19 ? row.model.setups.length : row.pickedFrom > 1 ? s.table.bestOf(row.pickedFrom) : s.table.setups(row.model.setups.length) }}<ChevronDown :size="13" />
        </button>
      </span>
      <WordList class="second" :class="{ words: sub }" :title="how.join(s.facts.listComma)" :words="how" :comma="s.facts.listComma" />
    </th>
    <td v-for="c in cols" :key="c" :class="`c-${c}`" class="num">
      <template v-if="c === 'pass'">
        <span class="pct">{{ formatMeasure('pass', row.result.rate) }}<small v-if="row.result.logCheck === 'not_checked'" class="unchecked" :title="s.page.copyCheckHelp">{{ s.table.unchecked }}</small></span>
        <span class="second">{{ basis }}</span>
        <span class="iv" :title="`95%: ${Math.round(row.result.lo * 100)}-${Math.round(row.result.hi * 100)}%`">
          <IntervalLine :rate="row.result.rate" :lo="row.result.lo" :hi="row.result.hi" :from="TABLE_SCALE_FROM" :edge="ranked ? edge : null" :muted="!ranked" :colour="slot !== null ? `var(--slot-${slot})` : 'var(--ink)'" />
        </span>
      </template>
      <template v-else-if="c === 'roles'">
        <span v-if="!sub && !taken" class="none">{{ s.roleState.untested }}</span>
        <template v-else-if="!sub">
          <RoleMarks :roles="row.model.roles" />
          <span class="second">{{ tally }}</span>
        </template>
      </template>
      <template v-else-if="c === 'tested'">{{ formatMonth(row.result.date) ?? s.notRecorded }}</template>
      <template v-else-if="c === 'released'">
        <template v-if="sub" />
        <template v-else-if="row.model.released">{{ formatMonth(row.model.released) }}</template>
        <span v-else class="none">{{ s.notRecorded }}</span>
      </template>
      <template v-else-if="isBar(c)">
        <span v-if="row.readings[c].value === null" class="none">{{ s.notRecorded }}</span>
        <span v-else class="val" :title="row.readings[c].from ? s.compare.from(row.readings[c].from!) : undefined">
          <span class="fig">{{ formatMeasure(c, row.readings[c].value) }}</span>
          <span class="track" aria-hidden="true"><span class="fill" :class="row.setup.place" :style="{ width: bar(c, row.readings[c].value!) }" /></span>
        </span>
        <span v-if="c === speedAt" class="second" :title="placeNoted(row.setup, s)">{{ placeShort(row.setup, s) }}</span>
      </template>
    </td>
  </tr>
</template>

<style scoped>
td, th { height: 42px; padding: 0 8px; border-bottom: 1px solid var(--line-2); vertical-align: middle; text-align: left; font-weight: 400; }
tr:hover > *, tr.hot > * { background: var(--hover); }
.c-pick { padding: 0 2px; }
.c-model { overflow: hidden; }
.line { display: flex; align-items: center; gap: 7px; min-width: 0; line-height: 18px; }
.name { font-weight: 600; font-size: 14.5px; overflow-wrap: anywhere; }
.name:hover { text-decoration: underline; text-underline-offset: 3px; }
.open { flex: none; display: inline-flex; align-items: center; gap: 2px; margin-left: auto; color: var(--ink-3); font-size: 12px; white-space: nowrap; }
.open:hover { color: var(--ink); }
.open svg { transition: transform .12s; }
.open[aria-expanded='true'] svg { transform: rotate(180deg); }
.second { display: block; color: var(--ink-3); font-size: 12px; line-height: 15px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.c-pass { position: relative; }
.pct { display: block; font-weight: 600; font-size: 14.5px; line-height: 18px; }
.unchecked { margin-left: 4px; color: var(--ink-3); font-size: 11.5px; font-weight: 400; }
.pct { white-space: nowrap; }
.iv { position: absolute; left: 88px; right: 12px; top: 0; bottom: 0; }
.c-pass .second { width: 80px; overflow: visible; }
.val { display: flex; align-items: center; gap: 7px; line-height: 18px; }
.fig { flex: none; min-width: 40px; text-align: right; }
.c-tokens .fig { min-width: 46px; }
.c-weights .fig { min-width: 58px; }
.track { flex: 1; min-width: 20px; height: 6px; }
.fill { display: block; height: 100%; background: var(--mark); }
.fill.cloud { background: transparent; box-shadow: inset 0 0 0 1.3px var(--mark); }
.c-tested, .c-released { white-space: nowrap; }

.off .pct { font-weight: 400; color: var(--ink-2); }
.off .name { font-weight: 500; }
.sub td, .sub th { background: var(--sunk); }
.c-model .second { white-space: normal; }
.words { padding: 4px 0; color: var(--ink-2); }
</style>
