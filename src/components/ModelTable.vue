<script setup lang="ts">
/** One row per model, showing its best comparable result. A row opens to its other setups. */
import { computed, ref } from 'vue'
import { useElementSize } from '@vueuse/core'
import { RouterLink } from 'vue-router'
import { ArrowDown, ArrowUp } from 'lucide-vue-next'
import ModelTableRow from './ModelTableRow.vue'
import { ROLES, defaultDir, leadersByPass, type ModelRow, type SortKey } from '@/lib/modelIndex'
import { listLines, visibleColumns, type ColumnId } from '@/lib/pageState'
import { TABLE_SCALE_FROM, hoveredId, modelIndex, usePage } from '@/lib/ui'

const props = defineProps<{ rows: ModelRow[] }>()
const { state, s, patch, modelLink } = usePage()

const WIDTHS: Record<ColumnId, number> = { pass: 170, solved: 160, toks: 122, cost: 98, tokens: 118, weights: 122, roles: 112, released: 80, tested: 72 }
const NAME = 214
const cols = computed(() => visibleColumns(state.value, modelIndex.value))
/** What the columns need. In less room the table scrolls sideways and the names stay. */
const need = computed(() => 38 + NAME + cols.value.reduce((n, c) => n + WIDTHS[c], 0))
const wrap = ref<HTMLElement | null>(null)
const { width } = useElementSize(wrap, { width: 900, height: 0 })
const wide = computed(() => need.value > width.value + 1)
const edge = computed(() => leadersByPass(props.rows)?.top.result.lo ?? null)
const top = computed(() => {
  const out: Partial<Record<ColumnId, number>> = {}
  for (const c of ['solved', 'toks', 'cost', 'tokens', 'weights'] as const) {
    out[c] = Math.max(0, ...props.rows.map((r) => r.readings[c].value ?? 0))
  }
  return out
})
const lines = computed(() => listLines(props.rows, state.value.openRow))

// Every column id is also a sort key.
function sortBy(key: SortKey) {
  const { sort } = state.value
  const dir = sort.key === key ? (sort.dir === 'asc' ? 'desc' : 'asc') : defaultDir(key)
  void patch({ sort: { key, dir } })
}
const ariaSort = (key: SortKey) => (state.value.sort.key !== key ? undefined : state.value.sort.dir === 'asc' ? 'ascending' : 'descending')
const help = (c: ColumnId) => (c === 'roles' || c === 'tested' ? s.value.table.sortBy(s.value.columns[c]) : s.value.measureHelp[c])
const toggleOpen = (id: string) => patch({ openRow: state.value.openRow === id ? null : id }, true)
const enter = (e: PointerEvent, row: ModelRow) => { if (e.pointerType === 'mouse') hoveredId.value = row.model.id }
</script>

<template>
  <div ref="wrap" class="wrap" :class="{ wide }">
    <table id="models" tabindex="-1" :style="wide ? { width: `${need}px` } : undefined">
      <caption class="sr">{{ s.table.caption }}</caption>
      <colgroup>
        <col style="width: 38px" />
        <col />
        <col v-for="c in cols" :key="c" :style="{ width: `${WIDTHS[c]}px` }" />
      </colgroup>
      <thead>
        <tr>
          <th scope="col"><span class="sr">{{ s.tray.title }}</span></th>
          <th scope="col" :aria-sort="ariaSort('name')">
            <button type="button" class="sort reach" :class="{ on: state.sort.key === 'name' }" :title="s.table.sortBy(s.model)" @click="sortBy('name')">
              {{ s.model }}<component :is="state.sort.dir === 'asc' ? ArrowUp : ArrowDown" v-if="state.sort.key === 'name'" :size="13" />
            </button>
          </th>
          <th v-for="c in cols" :key="c" scope="col" :aria-sort="ariaSort(c)">
            <button type="button" class="sort reach" :class="{ on: state.sort.key === c }" :title="help(c)" @click="sortBy(c)">
              {{ s.columns[c] }}<component :is="state.sort.dir === 'asc' ? ArrowUp : ArrowDown" v-if="state.sort.key === c" :size="13" />
            </button>
            <span v-if="c === 'pass'" class="scale num" aria-hidden="true"><span>{{ TABLE_SCALE_FROM * 100 }}%</span><span>100%</span></span>
            <span v-else-if="c === 'roles'" class="letters" aria-hidden="true"><abbr v-for="r in ROLES" :key="r" :title="s.roles[r]">{{ s.roleLetter[r] }}</abbr></span>
          </th>
        </tr>
      </thead>
      <tbody @pointerleave="hoveredId = null">
        <template v-for="l in lines" :key="l.key">
          <tr v-if="l.kind === 'split'" class="split">
            <td :colspan="cols.length + 2"><b>{{ s.table.unranked }} ({{ l.n }})</b> {{ s.table.unrankedHelp }}</td>
          </tr>
          <tr v-else-if="l.kind === 'all'" class="all">
            <td /><td :colspan="cols.length + 1"><RouterLink :to="modelLink(l.row.model.id)" class="link">{{ s.table.allSetups(l.n) }}</RouterLink></td>
          </tr>
          <ModelTableRow
            v-else :row="l.row" :sub="l.kind === 'setup'" :open="state.openRow === l.row.model.id"
            :hot="hoveredId === l.row.model.id && l.kind === 'model'" :cols="cols" :edge="edge" :top="top"
            @toggle="toggleOpen(l.row.model.id)" @pointerenter="enter($event, l.row)"
          />
        </template>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
@reference '../style.css';
.wrap.wide { position: relative; overflow-x: auto; }
table { width: 100%; table-layout: fixed; border-collapse: separate; border-spacing: 0; }
table:focus { outline: none; }

thead th { position: sticky; top: 0; z-index: 3; height: 42px; padding: 0 8px 5px; background: var(--page); border-bottom: 1px solid var(--ink); text-align: left; vertical-align: bottom; font-weight: 500; }
.wide thead th { position: relative; }
.wide :deep(tr > :nth-child(1):not([colspan])), .wide :deep(tr > :nth-child(2):not([colspan])) { position: sticky; left: 0; z-index: 2; background: var(--page); }
.wide :deep(tr > :nth-child(2):not([colspan])) { left: 38px; box-shadow: 1px 0 0 var(--line); }
.wide :deep(tr.sub > *), .wide :deep(tr.all > *) { background: var(--sunk); }
.sort { display: inline-flex; align-items: center; gap: 3px; color: var(--ink-2); font-size: 13px; white-space: nowrap; }
.sort:hover { color: var(--ink); }
.sort.on { color: var(--ink); font-weight: 600; box-shadow: 0 3px 0 var(--accent); }
.scale { position: absolute; left: 88px; right: 8px; bottom: 5px; display: flex; justify-content: space-between; color: var(--ink-3); font-size: 11px; font-weight: 400; }
.letters { position: absolute; left: 8px; bottom: 3px; display: inline-flex; gap: 3px; font-size: 11px; font-weight: 400; color: var(--ink-3); }
.letters abbr { width: 14px; text-align: center; text-decoration: none; }
th:has(.letters) .sort { margin-bottom: 14px; }

.split td { padding: 22px 8px 8px; border-bottom: 1px solid var(--ink); color: var(--ink-3); font-size: 13px; }
.split b { color: var(--ink); font-size: 14px; margin-right: 6px; }
.all td { padding: 9px 8px; background: var(--sunk); border-bottom: 1px solid var(--line-2); font-size: 13px; }
@media (pointer: coarse) { .letters { pointer-events: none; } }
</style>
