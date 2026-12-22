<script setup lang="ts">
/** A part of a long page under its heading. On a desk it is simply there; in less room the heading opens it. */
import { computed } from 'vue'
import { ChevronDown } from 'lucide-vue-next'
import { folds, narrow } from '@/lib/ui'

const props = defineProps<{ id: string; /** Open until the reader closes it. */ open?: boolean; /** No heading, never closed. */ bare?: boolean; /** What is inside, in a word or two. */ size: string }>()
const shown = computed(() => props.bare || !narrow.value || (folds.get(props.id) ?? props.open))
</script>

<template>
  <h3 v-if="!bare">
    <button v-if="narrow" type="button" class="turner" :aria-expanded="shown" :aria-controls="id" @click="folds.set(id, !shown)">
      <span class="what"><slot name="title" /></span><span class="quiet num nowrap">{{ size }}</span><ChevronDown :size="17" class="turn" />
    </button>
    <slot v-else name="title" />
  </h3>
  <!-- Closed parts can still be found with the browser's own search, which opens them. -->
  <div :id="id" class="inside" :hidden="shown ? undefined : ('until-found' as unknown as boolean)" @beforematch="folds.set(id, true)"><slot /></div>
</template>

<style scoped>
@reference '../style.css';
h3 { margin: 20px 0 2px; font-size: 15px; }
h3 :deep(.quiet) { margin-left: 6px; font-size: 13px; font-weight: 400; }
@media (width < theme(--breakpoint-narrow)) {
  h3 { margin: 0; border-bottom: 1px solid var(--line); }
  .turner { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 52px; padding: 6px 0; text-align: left; }
  .what { flex: 1; min-width: 0; }
  .what :deep(.quiet) { display: block; margin-left: 0; }
  .turn { flex: none; color: var(--ink-3); }
  [aria-expanded='true'] .turn { transform: rotate(180deg); }
  .inside:not([hidden]) { padding-bottom: 18px; }
}
@media (prefers-reduced-motion: no-preference) {
  .turn { transition: transform .18s; }
  .inside { transition: opacity .18s; }
  .inside[hidden] { opacity: 0; }
}
</style>
