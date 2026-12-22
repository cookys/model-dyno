<script setup lang="ts">
/**
 * What is picked for comparison, on every page. On a phone the same bar also holds the
 * filter and list/chart switches, so all three stay under the thumb; it starts with those two,
 * and the third comes up with the first pick.
 */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { ChartScatter, List, SlidersHorizontal, X } from 'lucide-vue-next'
import SlotBadge from './SlotBadge.vue'
import { filtersOpen, phone, usePage } from '@/lib/ui'
import { activeFilterCount } from '@/lib/pageState'

const { route, state, s, patch, linkTo, chosen, dropSlot } = usePage()
const onExplore = computed(() => route.path === '/')
const ready = computed(() => chosen.value.length >= 2)
const filterCount = computed(() => activeFilterCount(state.value))
</script>

<template>
  <div v-if="chosen.length || onExplore" class="tray bezel" :class="{ empty: !chosen.length }" role="region" :aria-label="s.tray.title">
    <div v-if="onExplore" class="switches">
      <button v-if="phone" type="button" class="sw" @click="filtersOpen = true">
        <SlidersHorizontal :size="18" />{{ s.filters.title }}<span v-if="filterCount" class="n num">{{ filterCount }}</span>
      </button>
      <button type="button" class="sw" @click="patch({ view: state.view === 'chart' ? 'list' : 'chart' }, true)">
        <component :is="state.view === 'chart' ? List : ChartScatter" :size="18" />{{ state.view === 'chart' ? s.chart.toList : s.chart.title }}
      </button>
    </div>

    <ul class="slots">
      <li v-for="p in chosen" :key="p.slot">
        <SlotBadge :slot-index="p.slot" />
        <span class="name">{{ p.row.model.name }}</span>
        <button type="button" class="x reach" :aria-label="s.tray.remove(p.row.model.name)" @click="dropSlot(p.slot)"><X :size="14" /></button>
      </li>
    </ul>
    <button v-if="chosen.length" type="button" class="clear" @click="patch({ sel: [] })">{{ s.tray.clear }}</button>
    <RouterLink v-if="ready" :to="linkTo('/compare')" class="go"><span class="set" aria-hidden="true"><SlotBadge v-for="p in chosen" :key="p.slot" small :slot-index="p.slot" /></span>{{ s.tray.go(chosen.length) }}</RouterLink>
    <component :is="onExplore ? 'span' : RouterLink" v-else :to="onExplore ? undefined : linkTo('/')" class="hint"><span class="set" aria-hidden="true"><SlotBadge v-for="p in chosen" :key="p.slot" small :slot-index="p.slot" /></span>{{ chosen.length ? s.tray.one : s.tray.add }}</component>
  </div>
</template>

<style scoped>
@reference '../style.css';
.tray {
  position: sticky; bottom: 0; z-index: 20; display: flex; align-items: center; gap: 12px;
  min-height: 52px; padding: 8px var(--gutter); background: var(--bezel); color: var(--bezel-ink);
}
.dark .tray { border-top: 1px solid var(--bezel-line); }
.slots { display: flex; gap: 8px; flex: 1; min-width: 0; }
.slots li { display: flex; align-items: center; gap: 8px; min-width: 0; height: 34px; padding: 0 4px 0 7px; border: 1px solid var(--bezel-line); border-radius: 3px; }
.name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.x { flex: none; padding: 6px; color: var(--bezel-ink-2); }
.x:hover { color: var(--bezel-ink); }
.clear { padding: 0 8px; height: 34px; color: var(--bezel-ink-2); white-space: nowrap; }
.clear:hover { color: var(--bezel-ink); }
.go { flex: none; display: inline-flex; align-items: center; height: 36px; padding: 0 18px; border-radius: 3px; background: var(--accent); color: var(--accent-ink); font-weight: 600; font-size: 15px; white-space: nowrap; }
.go:hover { filter: brightness(1.06); }
.hint { color: var(--bezel-ink-2); white-space: nowrap; }
.set, .switches { display: none; }
@media (width >= theme(--breakpoint-narrow)) { .tray.empty { display: none; } }
@media (pointer: coarse) { .go, .clear { height: 44px; } .clear { min-width: 44px; } }
@media (width < theme(--breakpoint-narrow)) {
  .switches { display: contents; }
  .sw { display: inline-flex; align-items: center; justify-content: center; gap: 7px; height: 44px; padding-right: 18px; border-right: 1px solid var(--bezel-line); font-size: 15px; white-space: nowrap; }
  .n { min-width: 18px; padding: 0 5px; line-height: 18px; border-radius: 9px; background: var(--bezel-ink); color: var(--bezel); font-size: 12px; font-weight: 700; text-align: center; }
}
@media (width < theme(--breakpoint-phone)) {
  .tray { gap: 0; padding: 0 0 env(safe-area-inset-bottom); min-height: 56px; }
  .sw { flex: 1 1 auto; height: 56px; padding: 0 8px; }
  .sw:last-child { border-right: 0; }
  .slots, .clear, .empty .hint { display: none; }
  .go, .hint { flex: 1.4 1 auto; height: 56px; border-radius: 0; display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 0 8px; font-size: 15px; }
  .hint { border-left: 1px solid var(--bezel-line); color: var(--bezel-ink); }
  .set { display: inline-flex; }
  .set > * { width: 20px; height: 20px; font-size: 12px; }
  .set > * + * { margin-left: -4px; box-shadow: -2px 0 0 var(--accent); }
}
/* A pick lands in the bar. */
@media (prefers-reduced-motion: no-preference) {
  .set > * { transition: translate .2s ease-out, opacity .2s; }
  @starting-style { .set > * { translate: 0 -18px; opacity: 0; } }
}
</style>
