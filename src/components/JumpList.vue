<script setup lang="ts">
/** Links to the sections of a long page. */
import { usePage } from '@/lib/ui'

defineProps<{ items: Array<{ id: string; label: string }>; label: string }>()
const { route, router } = usePage()
function go(id: string) {
  void router.replace({ query: { ...route.query, at: id } })
  const section = document.getElementById(id)
  section?.scrollIntoView()
  section?.focus({ preventScroll: true })
}
</script>

<template>
  <nav class="jump" :aria-label="label">
    <a v-for="i in items" :key="i.id" class="link" :href="router.resolve({ query: { ...route.query, at: i.id } }).href" @click.prevent="go(i.id)">{{ i.label }}</a>
  </nav>
</template>

<style scoped>
.jump { display: flex; flex-wrap: wrap; gap: 6px 20px; margin-top: 12px; font-size: 14px; }
@media (max-width: 719px) { .jump { gap: 0 18px; } .jump a { padding: 6px 0; } }
</style>
