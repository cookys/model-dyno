<script setup lang="ts">
/** Every ranked model as a tick, this one marked. Better is always to the right. */
import { computed } from 'vue'
import { MEASURE_SPECS, type FieldPosition } from '@/lib/modelIndex'

const props = defineProps<{ position: FieldPosition }>()
const at = computed(() => {
  const { better, scale } = MEASURE_SPECS[props.position.measure]
  const f = scale === 'log' ? Math.log : (v: number) => v
  const all = props.position.field.map(f)
  const lo = Math.min(...all)
  const span = Math.max(...all) - lo || 1
  return (v: number) => {
    const share = (f(v) - lo) / span
    return `${(better === 'high' ? share : 1 - share) * 100}%`
  }
})
</script>

<template>
  <span class="strip" aria-hidden="true">
    <span v-for="(v, i) in position.field" :key="i" class="tick" :style="{ left: at(v) }" />
    <span class="me" :style="{ left: at(position.value) }" />
  </span>
</template>

<style scoped>
.strip { position: relative; display: block; height: 22px; margin: 0 6px; }
.tick { position: absolute; top: 4px; bottom: 4px; width: 1.5px; margin-left: -.75px; background: var(--mark); opacity: .55; }
.me { position: absolute; top: 0; bottom: 0; width: 8px; margin-left: -4px; background: var(--accent); border: 1.5px solid var(--ink); border-radius: 2px; }
</style>
