<script setup lang="ts">
/** Phone: the filters in a sheet that rises from the bottom bar. Its head and its button stay in sight. */
import { ref, watch } from 'vue'
import FilterControls from './FilterControls.vue'
import { NO_FILTER } from '@/lib/modelIndex'
import { filtersOpen, usePage } from '@/lib/ui'

defineProps<{ count: number }>()
const { s, patch } = usePage()
const sheet = ref<HTMLDialogElement | null>(null)
watch(filtersOpen, (open) => (open ? sheet.value?.showModal() : sheet.value?.close()), { flush: 'post' })
</script>

<template>
  <dialog ref="sheet" class="sheet" :aria-label="s.filters.title" @close="filtersOpen = false" @click.self="filtersOpen = false">
    <div class="in">
      <div class="head">
        <h2>{{ s.filters.title }}</h2>
        <button type="button" class="ctl plain" @click="patch({ ...NO_FILTER })">{{ s.filters.clear }}</button>
      </div>
      <FilterControls v-if="filtersOpen" stacked />
      <div class="last"><button type="button" class="ctl solid done" @click="filtersOpen = false">{{ s.filters.done }} {{ s.modelsLeft(count) }}</button></div>
    </div>
  </dialog>
</template>

<style scoped>
.sheet { position: fixed; inset: auto 0 0; width: 100%; max-width: none; max-height: 90dvh; margin: 0; padding: 0; border: 0; border-top: 4px solid var(--accent); background: var(--page); color: var(--ink); overflow-y: auto; overscroll-behavior: contain; }
.sheet::backdrop { background: rgb(0 0 0 / .5); }
.in { padding: 0 var(--gutter); }
.head, .last { position: sticky; z-index: 1; background: var(--page); }
.head { top: 0; display: flex; justify-content: space-between; align-items: center; padding: 8px 0; }
.last { bottom: 0; margin-top: 4px; padding: 12px 0 max(12px, env(safe-area-inset-bottom)); }
.done { width: 100%; justify-content: center; height: 48px; font-size: 16px; }
@media (prefers-reduced-motion: no-preference) {
  .sheet, .sheet::backdrop { transition: translate .22s ease-out, opacity .22s, display .22s allow-discrete, overlay .22s allow-discrete; }
  .sheet:not([open]) { translate: 0 100%; }
  .sheet:not([open])::backdrop { opacity: 0; }
  @starting-style { .sheet[open] { translate: 0 100%; } .sheet[open]::backdrop { opacity: 0; } }
}
</style>
