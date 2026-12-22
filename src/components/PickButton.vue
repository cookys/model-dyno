<script setup lang="ts">
/** Adds a result to the comparison, or takes it out. Once in, it shows its letter. */
import { computed } from 'vue'
import { Plus } from 'lucide-vue-next'
import SlotBadge from './SlotBadge.vue'
import type { ModelRow } from '@/lib/modelIndex'
import { usePage } from '@/lib/ui'

const props = defineProps<{ row: ModelRow }>()
const { s, slotOf, isFull, toggle } = usePage()
const slot = computed(() => slotOf(props.row))
const words = computed(() => {
  const name = props.row.model.name
  if (slot.value !== null) return s.value.table.remove(name)
  return isFull.value ? s.value.table.full : s.value.table.add(name)
})
</script>

<template>
  <button
    type="button" class="pick" :class="{ on: slot !== null }" :aria-pressed="slot !== null"
    :aria-label="words" :title="words" :disabled="slot === null && isFull" @click="toggle(row)"
  >
    <SlotBadge v-if="slot !== null" :slot-index="slot" />
    <span v-else class="plus"><Plus :size="14" /></span>
  </button>
</template>

<style scoped>
@reference '../style.css';
.pick { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; }
.pick > * { flex: none; }
.plus { display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; border: 1px solid var(--mark); border-radius: 3px; color: var(--ink-2); }
.pick:hover .plus { border-color: var(--ink); background: var(--accent); color: var(--accent-ink); }
@media (width < theme(--breakpoint-phone)), (pointer: coarse) {
  .pick { width: 48px; height: 48px; }
  .plus { width: 26px; height: 26px; }
}
@media (prefers-reduced-motion: no-preference) {
  .pick .badge { transition: scale .16s ease-out; }
  @starting-style { .pick .badge { scale: .4; } }
}
</style>
