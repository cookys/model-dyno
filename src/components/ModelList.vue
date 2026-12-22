<script setup lang="ts">
/** The table's content for a phone: three numbers a model, and the button under the thumb. */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { ChevronDown } from 'lucide-vue-next'
import PickButton from './PickButton.vue'
import SlotBadge from './SlotBadge.vue'
import RoleMarks from './RoleMarks.vue'
import IntervalLine from './IntervalLine.vue'
import WordList from './WordList.vue'
import { leadersByPass, type ModelRow } from '@/lib/modelIndex'
import { listLines, type ColumnId } from '@/lib/pageState'
import { TABLE_SCALE_FROM, formatMeasure, formatMonth, placeShort, setupWords, usePage } from '@/lib/ui'

const props = defineProps<{
  rows: ModelRow[]
  /** The rows are setups of one model, on that model's own page. */
  setups?: boolean
  /** Low end of the best result; taken from `rows` when they are the ranking itself. */
  best?: number | null
}>()
const { state, s, patch, modelLink, slotOf, slotOfModel } = usePage()

const lines = computed(() => (props.setups
  ? props.rows.map((row) => ({ kind: 'setup' as const, key: row.setup.code, row }))
  : listLines(props.rows, state.value.openRow)))
const edge = computed(() => props.best ?? leadersByPass(props.rows)?.top.result.lo ?? null)
/** Pass rate, speed, and cost; whatever the list is sorted by is always among them. */
const cells = computed<ColumnId[]>(() => {
  const key = state.value.sort.key
  return key === 'name' || key === 'pass' || key === 'solved' || key === 'cost' ? ['pass', 'solved', 'cost'] : ['pass', 'solved', key]
})
const toggleOpen = (id: string) => patch({ openRow: state.value.openRow === id ? null : id }, true)

function value(c: ColumnId, row: ModelRow): string | null {
  if (c === 'tested') return formatMonth(row.result.date)
  if (c === 'released') return formatMonth(row.model.released)
  return c === 'roles' ? null : formatMeasure(c, row.readings[c].value)
}
const basis = (row: ModelRow) => `${row.result.passed}/${row.result.graded}, ${row.standing === 'ranked' || row.standing === 'otherExam' ? row.result.exam.label : s.value.standing[row.standing]}`
</script>

<template>
  <ul id="models" class="list" :class="{ flat: setups }" tabindex="-1" :aria-label="setups ? s.page.setups : s.table.caption">
    <template v-for="l in lines" :key="l.key">
      <li v-if="l.kind === 'split'" class="split"><b>{{ s.table.unranked }} ({{ l.n }})</b> {{ s.table.unrankedHelp }}</li>
      <li v-else-if="l.kind === 'all'" class="more"><RouterLink :to="modelLink(l.row.model.id)" class="link">{{ s.table.allSetups(l.n) }}</RouterLink></li>
      <li v-else class="item" :class="{ sub: l.kind === 'setup', off: l.row.standing !== 'ranked' }">
        <div class="body">
          <p v-if="l.kind === 'model'" class="line">
            <RouterLink :to="modelLink(l.row.model.id)" class="name">{{ l.row.model.name }}</RouterLink>
            <SlotBadge v-if="slotOf(l.row) === null && slotOfModel.has(l.row.model.id)" small hollow :title="s.table.otherSetup" :slot-index="slotOfModel.get(l.row.model.id)!" />
          </p>
          <p class="how"><WordList :words="[...setupWords(l.row.setup, s, l.kind === 'setup' ? 'full' : 'short'), placeShort(l.row.setup, s), ...(l.row.result.logCheck === 'not_checked' ? [s.table.uncheckedFull] : [])]" :comma="s.facts.listComma" /></p>
          <dl class="nums num">
            <div v-for="c in cells" :key="c">
              <dt>{{ c === 'pass' ? basis(l.row) : s.columns[c] }}</dt>
              <dd v-if="c === 'pass'" class="pass">
                {{ formatMeasure('pass', l.row.result.rate) }}
                <span class="iv"><IntervalLine :rate="l.row.result.rate" :lo="l.row.result.lo" :hi="l.row.result.hi" :from="TABLE_SCALE_FROM" :edge="l.row.standing === 'ranked' ? edge : null" :muted="l.row.standing !== 'ranked'" :colour="slotOf(l.row) !== null ? `var(--slot-${slotOf(l.row)})` : 'var(--ink)'" /></span>
              </dd>
              <dd v-else-if="c === 'roles'"><RoleMarks :roles="l.row.model.roles" /></dd>
              <dd v-else-if="value(c, l.row) === null" class="none">{{ s.notRecorded }}</dd>
              <dd v-else>{{ value(c, l.row) }}</dd>
            </div>
          </dl>
        </div>
        <div class="side">
          <PickButton :row="l.row" />
          <button v-if="l.kind === 'model' && l.row.model.setups.length > 1" type="button" class="open num" :aria-expanded="state.openRow === l.row.model.id" :aria-label="s.table.openSetups(l.row.model.name)" @click="toggleOpen(l.row.model.id)">{{ l.row.model.setups.length }}<ChevronDown :size="15" /></button>
        </div>
      </li>
    </template>
  </ul>
</template>

<style scoped>
.list:focus { outline: none; }
.item { display: flex; gap: 4px; padding: 10px 4px 10px 16px; border-bottom: 1px solid var(--line); }
.body { flex: 1; min-width: 0; }
.line { display: flex; align-items: center; gap: 8px; }
.name { font-size: 17px; font-weight: 600; line-height: 1.3; overflow-wrap: anywhere; }
.how { color: var(--ink-3); font-size: 13px; }
.sub { background: var(--sunk); }
.sub .how { color: var(--ink-2); }
.flat .sub { background: none; padding-left: 0; }
.nums { display: grid; grid-template-columns: 1.35fr 1fr 1fr; gap: 8px; margin-top: 6px; }
.nums > div { display: flex; flex-direction: column-reverse; }
dt { color: var(--ink-3); font-size: 12px; line-height: 1.3; white-space: nowrap; }
dd { font-size: 16px; line-height: 1.35; }
dd.none { font-size: 13px; line-height: 21.6px; }
.pass { display: flex; align-items: center; gap: 8px; font-weight: 600; }
.iv { flex: 1; height: 20px; margin-right: 8px; }
.off .pass { font-weight: 400; }
.side { display: flex; flex-direction: column; align-items: center; justify-content: space-between; }
.open { display: inline-flex; align-items: center; justify-content: center; gap: 1px; width: 48px; height: 36px; color: var(--ink-3); font-size: 13px; }
.open[aria-expanded='true'] svg { transform: rotate(180deg); }
.split { padding: 22px 16px 10px; color: var(--ink-3); font-size: 13.5px; border-bottom: 1px solid var(--ink); }
.split b { display: block; color: var(--ink); font-size: 16px; }
.more { padding: 13px 16px; background: var(--sunk); border-bottom: 1px solid var(--line); }
</style>
