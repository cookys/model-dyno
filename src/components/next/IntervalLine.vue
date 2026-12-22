<script setup lang="ts">
/**
 * A pass rate as a dot with its 95% interval, on a shared scale. `edge` is the low end of the
 * best result: an interval that reaches it cannot be told apart from the best.
 */
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  rate: number
  lo: number
  hi: number
  /** Left end of the scale; the right end is always 100%. */
  from?: number
  edge?: number | null
  colour?: string
  muted?: boolean
  big?: boolean
}>(), { from: 0.4, edge: null, colour: 'var(--ink)', muted: false, big: false })

const at = (v: number) => Math.max(0, Math.min(1, (v - props.from) / (1 - props.from))) * 100
const left = computed(() => at(props.lo))
const right = computed(() => at(props.hi))
const dot = computed(() => at(props.rate))
</script>

<template>
  <span class="plot" :class="{ muted, big }" aria-hidden="true">
    <span v-if="edge !== null" class="edge" :style="{ left: `${at(edge)}%` }" />
    <span class="bar" :style="{ left: `${left}%`, width: `${right - left}%`, background: colour }" />
    <span v-if="rate >= from" class="dot" :style="{ left: `${dot}%`, background: colour }" />
    <span v-else class="off" />
  </span>
</template>

<style scoped>
.plot { position: relative; display: block; height: 100%; min-height: 14px; }
.bar { position: absolute; top: 50%; height: 2px; margin-top: -1px; opacity: .5; }
.dot { position: absolute; top: 50%; width: 7px; height: 7px; margin: -3.5px 0 0 -3.5px; border-radius: 50%; }
.off { position: absolute; left: 0; top: 50%; margin-top: -4px; border: 4px solid transparent; border-right-color: var(--mark); border-left: 0; }
.edge { position: absolute; top: 0; bottom: 0; width: 0; border-left: 1px dashed var(--mark); }
.muted .bar { opacity: .3; }
.muted .dot { opacity: .55; }
.big .bar { height: 4px; margin-top: -2px; border-radius: 2px; opacity: .45; }
.big .dot { width: 12px; height: 12px; margin: -6px 0 0 -6px; box-shadow: 0 0 0 2px var(--page); }
</style>
