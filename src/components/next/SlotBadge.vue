<script setup lang="ts">
/** The letter and colour a selected model keeps everywhere. */
import { SLOT_LETTERS } from '@/lib/nextUi'

/** `hollow`: the model is selected, but with another setup than the one shown here. */
defineProps<{ slotIndex: number; small?: boolean; hollow?: boolean }>()
</script>

<template>
  <span
    class="badge"
    :class="{ small }"
    :style="hollow
      ? { boxShadow: `inset 0 0 0 2px var(--slot-${slotIndex})`, color: 'var(--ink)' }
      : { background: `var(--slot-${slotIndex})`, color: `var(--slot-ink-${slotIndex})` }"
  >{{ SLOT_LETTERS[slotIndex] }}</span>
</template>

<style scoped>
.badge {
  display: inline-flex; align-items: center; justify-content: center; flex: none;
  width: 20px; height: 20px; border-radius: 3px;
  font-size: 13px; font-weight: 700; line-height: 1;
}
.small { width: 16px; height: 16px; font-size: 11px; border-radius: 2px; }
</style>
