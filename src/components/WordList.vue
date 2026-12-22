<script setup lang="ts">
/** A list that may wrap between its words, never inside one: a date stays on one line. */
defineProps<{ words: string[]; comma: string }>()
</script>

<template>
  <span><template v-for="(w, i) in words" :key="i">{{ i && comma.endsWith(' ') ? ' ' : '' }}<span class="word">{{ i < words.length - 1 ? w + comma.trimEnd() : w }}</span></template></span>
</template>

<style scoped>
.word { white-space: nowrap; }
</style>
