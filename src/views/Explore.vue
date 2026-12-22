<script setup lang="ts">
/** Home: the answers, the filters, and one set of models drawn as a chart and as a list. */
import { computed, watchEffect } from 'vue'
import { ArrowDown, ArrowUp, Search } from 'lucide-vue-next'
import AnswerStrip from '@/components/AnswerStrip.vue'
import FilterControls from '@/components/FilterControls.vue'
import FilterSheet from '@/components/FilterSheet.vue'
import ActiveFilters from '@/components/ActiveFilters.vue'
import ColumnPicker from '@/components/ColumnPicker.vue'
import TradeoffChart from '@/components/TradeoffChart.vue'
import ModelTable from '@/components/ModelTable.vue'
import ModelList from '@/components/ModelList.vue'
import { NO_FILTER, ROLES, defaultDir, selectRows, sortRows, type SortKey } from '@/lib/modelIndex'
import { COLUMNS, activeFilterCount } from '@/lib/pageState'
import { filtersOpen, modelIndex, narrow, phone, usePage } from '@/lib/ui'

const { state, s, patch } = usePage()

const rows = computed(() => sortRows(selectRows(modelIndex.value, state.value), state.value.sort))
const total = computed(() => modelIndex.value.models.length)
const filtered = computed(() => activeFilterCount(state.value) > 0)
const SORTS: SortKey[] = ['name', ...COLUMNS]
const setSort = (e: Event) => {
  const key = (e.target as HTMLSelectElement).value as SortKey
  void patch({ sort: { key, dir: defaultDir(key) } })
}
const turn = () => patch({ sort: { key: state.value.sort.key, dir: state.value.sort.dir === 'asc' ? 'desc' : 'asc' } })
watchEffect(() => { document.title = `${s.value.headline} | ${s.value.site}` })
</script>

<template>
  <div class="explore">
    <div class="intro">
      <h1>{{ s.headline }}</h1>
      <p v-if="modelIndex.current" class="quiet num">{{ s.basis(total, modelIndex.current.tasks ?? 0, modelIndex.current.label) }}</p>
    </div>
    <AnswerStrip />

    <FilterControls v-if="!phone" class="controls" />
    <FilterSheet v-else :count="rows.length" />

    <div class="bar">
      <p class="count num" aria-live="polite"><b>{{ s.modelsLeft(rows.length) }}</b> <span v-if="filtered" class="quiet">{{ s.ofAll(total) }}</span></p>
      <ActiveFilters />
      <div class="tools">
        <button v-if="phone" type="button" class="ctl plain" :aria-label="s.filters.search" @click="filtersOpen = 'search'"><Search :size="18" /></button>
        <template v-if="narrow && state.view === 'list'">
          <select class="ctl plain" :aria-label="s.table.sort" :value="state.sort.key" @change="setSort">
            <option v-for="k in SORTS" :key="k" :value="k">{{ k === 'name' ? s.model : s.columns[k] }}</option>
          </select>
          <button type="button" class="ctl plain" :aria-label="s.table.reverse" @click="turn"><component :is="state.sort.dir === 'asc' ? ArrowUp : ArrowDown" :size="17" /></button>
        </template>
        <ColumnPicker v-if="!phone && (!narrow || state.view === 'list')" />
      </div>
    </div>

    <div v-if="!rows.length" class="nobody">
      <h2>{{ s.noneLeft }}</h2>
      <p class="quiet">{{ s.noneLeftHint }}</p>
      <button type="button" class="ctl" @click="patch({ ...NO_FILTER })">{{ s.filters.clear }}</button>
    </div>
    <template v-else-if="narrow">
      <TradeoffChart v-if="state.view === 'chart'" class="alone" :rows="rows" />
      <ModelList v-else :rows="rows" />
    </template>
    <div v-else class="split">
      <TradeoffChart class="side" :rows="rows" />
      <div class="main">
        <ModelTable :rows="rows" />
        <p class="foot quiet">{{ s.table.tieLine }}</p>
        <p class="foot quiet">{{ s.columns.roles }}{{ s.facts.colon }}<template v-for="(r, i) in ROLES" :key="r">{{ i ? s.facts.listComma : '' }}<b>{{ s.roleLetter[r] }}</b> {{ s.roles[r] }}</template></p>
      </div>
    </div>
  </div>
</template>

<style scoped>
@reference '../style.css';
.explore { max-width: 1760px; margin: 0 auto; padding: 16px var(--gutter) 32px; }
.intro { display: flex; align-items: baseline; gap: 16px; margin-bottom: 12px; }
.controls { margin-top: 14px; }
.bar { display: flex; align-items: center; gap: 14px; min-height: 32px; margin-top: 8px; }
.count b { font-size: 16px; font-weight: 600; }
.tools { display: flex; align-items: center; margin-left: auto; }
.split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(944px, 66.5%); gap: 24px; align-items: start; margin-top: 4px; }
.side { position: sticky; top: 8px; }
.foot { margin-top: 10px; font-size: 13px; }
.nobody { padding: 72px 0 120px; text-align: center; }
.nobody p { margin: 6px 0 16px; }
@media (width < theme(--breakpoint-split)) {
  .split { grid-template-columns: minmax(0, 1fr); }
  .side { position: static; }
}
@media (width < theme(--breakpoint-phone)) {
  .explore { padding: 14px 0 0; }
  .intro { display: block; padding: 0 var(--gutter); }
  .intro p { font-size: 13.5px; }
  .bar { flex-wrap: wrap; gap: 0 12px; padding: 0 var(--gutter); }
  .tools { order: -1; margin-right: -10px; }
  .count { order: -2; }
  .alone { padding: 0 var(--gutter) 24px; }
}
</style>
