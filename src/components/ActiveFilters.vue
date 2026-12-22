<script setup lang="ts">
/** The filters in force, each removable, beside the number of models they leave. */
import { computed } from 'vue'
import { X } from 'lucide-vue-next'
import { NO_FILTER, ROLES, type ModelFilter } from '@/lib/modelIndex'
import { usePage } from '@/lib/ui'

const { state, s, patch } = usePage()
interface Chip { key: string; text: string; off: Partial<ModelFilter> }
const chips = computed<Chip[]>(() => {
  const f = state.value
  const c = s.value.chip
  const out: Chip[] = []
  const add = (on: unknown, key: string, text: () => string, off: Partial<ModelFilter>) => { if (on) out.push({ key, text: text(), off }) }
  add(f.q, 'q', () => c.q(f.q), { q: '' })
  add(f.place, 'place', () => c.place[f.place!], { place: null })
  add(f.fitGb, 'fit', () => c.fit(f.fitGb!), { fitGb: null })
  add(f.minPass, 'min', () => c.min(f.minPass!), { minPass: null })
  if (f.roles.length === ROLES.length) add(true, 'roles', () => s.value.filters.roleAll, { roles: [] })
  else for (const r of f.roles) add(true, r, () => c.role(s.value.roles[r]), { roles: f.roles.filter((x) => x !== r) })
  add(f.open, 'open', () => c.open, { open: false })
  add(f.testedSince, 'tested', () => c.tested(f.testedSince!), { testedSince: null })
  add(f.releasedSince, 'released', () => c.released(f.releasedSince!), { releasedSince: null })
  return out
})
</script>

<template>
  <ul v-if="chips.length" class="chips" :aria-label="s.filters.title">
    <li v-for="c in chips" :key="c.key">
      <button type="button" class="chip reach" :aria-label="`${s.filters.remove}: ${c.text}`" @click="patch(c.off)">{{ c.text }}<X :size="13" /></button>
    </li>
    <li v-if="chips.length > 1"><button type="button" class="link all reach" @click="patch({ ...NO_FILTER })">{{ s.filters.clear }}</button></li>
  </ul>
</template>

<style scoped>
@reference '../style.css';
.chips { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.chip { display: inline-flex; align-items: center; gap: 5px; height: 26px; padding: 0 7px 0 9px; border-radius: 3px; background: var(--accent-soft); font-size: 13px; white-space: nowrap; }
.chip:hover { background: var(--accent); color: var(--accent-ink); }
.all { font-size: 13px; margin-left: 4px; }
@media (width < theme(--breakpoint-phone)), (pointer: coarse) {
  .chips { gap: 10px 8px; margin: 5px 0; }
  .chip, .all { height: 34px; font-size: 14px; }
}
@media (width < theme(--breakpoint-phone)) { .chips { flex-basis: 100%; } }
</style>
