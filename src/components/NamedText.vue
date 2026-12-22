<script setup lang="ts">
/** A sentence in which each compared model is written as its letter and name. */
import { computed } from 'vue'
import SlotBadge from './SlotBadge.vue'
import { splitTokens } from '@/lib/compareWords'

const props = defineProps<{ text: string; columns: Array<{ slot: number; name: string }> }>()
const parts = computed(() => splitTokens(props.text))
</script>

<template>
  <span><template v-for="(p, i) in parts" :key="i"><template v-if="typeof p === 'string'">{{ p }}</template><span v-else class="who"><SlotBadge small :slot-index="columns[p].slot" /> {{ columns[p].name }}</span></template></span>
</template>

<style scoped>
.who { font-weight: 600; white-space: nowrap; }
.who :deep(.badge) { vertical-align: 1px; }
</style>
