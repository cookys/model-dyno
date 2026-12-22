<script setup lang="ts">
/** Links to the sections of a long page. In little room they are one line that stays in sight and marks the section being read. */
import { onMounted, ref, watch } from 'vue'
import { useEventListener } from '@vueuse/core'
import { usePage } from '@/lib/ui'

const props = defineProps<{ items: Array<{ id: string; label: string }>; label: string }>()
const { route, router } = usePage()
const bar = ref<HTMLElement | null>(null)
const here = ref<string | null>(null)

let jumped = false
function look() {
  // The last sections of a page may never reach the top: the one asked for stays marked.
  if (jumped) return void (jumped = false)
  here.value = props.items.filter((i) => (document.getElementById(i.id)?.getBoundingClientRect().top ?? Infinity) < 120).pop()?.id ?? null
}
onMounted(look)
useEventListener(window, 'scroll', look, { passive: true })
watch(here, (id) => {
  const link = bar.value?.querySelector<HTMLElement>(`[data-to="${id}"]`)
  bar.value?.scrollTo({ left: link ? link.offsetLeft - (bar.value.clientWidth - link.offsetWidth) / 2 : 0 })
}, { flush: 'post' })

function go(id: string) {
  void router.replace({ query: { ...route.query, at: id } })
  const section = document.getElementById(id)
  const was = scrollY
  section?.scrollIntoView()
  section?.focus({ preventScroll: true })
  jumped = scrollY !== was
  here.value = id
}
</script>

<template>
  <nav ref="bar" class="jump" :aria-label="label">
    <a v-for="i in items" :key="i.id" class="link" :class="{ on: here === i.id }" :aria-current="here === i.id ? 'true' : undefined" :data-to="i.id" :href="router.resolve({ query: { ...route.query, at: i.id } }).href" @click.prevent="go(i.id)">{{ i.label }}</a>
  </nav>
</template>

<style scoped>
@reference '../style.css';
.jump { display: flex; flex-wrap: wrap; gap: 6px 20px; margin-top: 12px; font-size: 14px; }
@media (width < theme(--breakpoint-narrow)) {
  .jump {
    position: sticky; top: 0; z-index: 6; flex-wrap: nowrap; gap: 0; height: var(--stick); margin: 8px calc(-1 * var(--gutter)) 0; padding: 0 calc(var(--gutter) - 10px);
    overflow-x: auto; scrollbar-width: none; background: var(--page); border-bottom: 1px solid var(--line);
  }
  .jump a { flex: none; display: inline-flex; align-items: center; padding: 3px 10px 0; border-bottom: 3px solid transparent; color: var(--ink-2); text-decoration: none; white-space: nowrap; }
  .jump a.on { border-bottom-color: var(--accent); color: var(--ink); font-weight: 600; }
}
@media (width >= theme(--breakpoint-narrow)) and (pointer: coarse) {
  .jump { gap: 0 20px; }
  .jump a { display: inline-flex; align-items: center; min-width: 44px; min-height: 44px; }
}
@media (prefers-reduced-motion: no-preference) { .jump { scroll-behavior: smooth; } }
</style>
