<script setup lang="ts">
/** Phone: the filters in a sheet that rises from the bottom bar. */
import { ref, watch } from 'vue'
import FilterControls from './FilterControls.vue'
import { NO_FILTER } from '@/lib/modelIndex'
import { filtersOpen, usePage } from '@/lib/nextUi'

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
      <button type="button" class="ctl solid done" @click="filtersOpen = false">{{ s.filters.done }} {{ s.modelsLeft(count) }}</button>
    </div>
  </dialog>
</template>

<style scoped>
.sheet { position: fixed; inset: auto 0 0; width: 100%; max-width: none; max-height: 90dvh; margin: 0; padding: 0; border: 0; border-top: 4px solid var(--accent); background: var(--page); color: var(--ink); overflow-y: auto; }
.sheet::backdrop { background: rgb(0 0 0 / .5); }
.in { padding: 14px 16px 16px; }
.head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
.done { width: 100%; justify-content: center; height: 48px; margin-top: 16px; font-size: 16px; }
</style>
