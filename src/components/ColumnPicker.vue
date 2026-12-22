<script setup lang="ts">
/** Chooses the table's columns. The pass rate stays, because it names the exam version. */
import { computed, ref } from 'vue'
import { onClickOutside, onKeyStroke } from '@vueuse/core'
import { Columns3 } from 'lucide-vue-next'
import { COLUMNS, visibleColumns, type ColumnId } from '@/lib/pageState'
import { modelIndex, usePage } from '@/lib/ui'

const { state, s, patch } = usePage()
const root = ref<HTMLElement | null>(null)
const open = ref(false)
onClickOutside(root, () => { open.value = false })
onKeyStroke('Escape', () => { open.value = false })

const shown = computed(() => visibleColumns(state.value, modelIndex.value))
function flip(c: ColumnId) {
  void patch({ cols: COLUMNS.filter((x) => (x === c ? !shown.value.includes(x) : shown.value.includes(x))) }, true)
}
</script>

<template>
  <div ref="root" class="picker">
    <button type="button" class="ctl plain" :aria-expanded="open" aria-controls="column-list" @click="open = !open"><Columns3 :size="15" />{{ s.table.columns }}</button>
    <div v-if="open" id="column-list" class="panel">
      <label v-for="c in COLUMNS" :key="c">
        <input type="checkbox" :checked="shown.includes(c)" :disabled="c === 'pass'" @change="flip(c)" />{{ s.columns[c] }}
      </label>
      <button v-if="state.cols" type="button" class="link" @click="patch({ cols: null }, true)">{{ s.table.resetColumns }}</button>
    </div>
  </div>
</template>

<style scoped>
.picker { position: relative; }
.panel { position: absolute; right: 0; top: calc(var(--tap) + 4px); z-index: 10; display: grid; gap: 2px; width: max-content; padding: 10px 16px 12px 12px; background: var(--page); border: 1px solid var(--ink); border-radius: 3px; }
.panel label { display: flex; align-items: center; gap: 9px; min-height: calc(var(--tap) - 4px); cursor: pointer; }
.panel input { width: 16px; height: 16px; accent-color: var(--ink); }
.panel .link { justify-self: start; margin-top: 4px; font-size: 13px; }
@media (pointer: coarse) { .panel { gap: 0; } .panel label, .panel .link { min-height: 44px; font-size: 15px; } }
</style>
