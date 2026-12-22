<script setup lang="ts">
/** Frame of the /next pages: header, page, selection tray. */
import { computed, onMounted, watch } from 'vue'
import { RouterLink, RouterView } from 'vue-router'
import { Monitor, Moon, Sun } from 'lucide-vue-next'
import { mode } from '@/lib/theme'
import { error, generatedAt, loadAllData, loading } from '@/lib/store'
import { locale, usePage } from '@/lib/nextUi'
import SelectionTray from '@/components/next/SelectionTray.vue'
import './next.css'

const { route, router, state, lang, s, patch, linkTo, chosen } = usePage()

const pages = computed(() => [
  { path: '/next', label: s.value.nav.explore },
  { path: '/next/compare', label: s.value.nav.compare },
  { path: '/next/method', label: s.value.nav.method },
])

const THEMES = ['auto', 'light', 'dark'] as const
const themeIcon = computed(() => ({ auto: Monitor, light: Sun, dark: Moon })[mode.value])
function nextTheme() {
  mode.value = THEMES[(THEMES.indexOf(mode.value) + 1) % THEMES.length]
}

// The language belongs in the address: a shared link opens in the language it was sent in.
onMounted(async () => {
  await router.isReady()
  if (!state.value.lang) void patch({ lang: lang.value }, true)
})
watch(lang, (l) => {
  document.documentElement.lang = l === 'zh' ? 'zh-Hant-TW' : 'en'
  if (locale.value !== l) locale.value = l
}, { immediate: true })
watch(() => route.path, () => window.scrollTo(0, 0))
</script>

<template>
  <div class="nx" :lang="lang === 'zh' ? 'zh-Hant-TW' : 'en'">
    <a class="skip" href="#models" @click.prevent="($event.target as HTMLElement).ownerDocument.getElementById('models')?.focus()">{{ s.skip }}</a>
    <header class="bezel top">
      <RouterLink :to="linkTo('/next')" class="mark">{{ s.site }}</RouterLink>
      <nav>
        <RouterLink v-for="p in pages" :key="p.path" :to="linkTo(p.path)" class="tab" :class="{ here: route.path === p.path }" :aria-current="route.path === p.path ? 'page' : undefined">
          {{ p.label }}<span v-if="p.path === '/next/compare' && chosen.length" class="count num">{{ chosen.length }}</span>
        </RouterLink>
      </nav>
      <span class="grow" />
      <span v-if="generatedAt" class="date num">{{ s.dataOf(generatedAt.slice(0, 10)) }}</span>
      <RouterLink to="/" class="old">{{ s.nav.old }}</RouterLink>
      <button type="button" class="tool" :aria-label="s.langName" @click="patch({ lang: lang === 'zh' ? 'en' : 'zh' }, true)">{{ lang === 'zh' ? 'English' : '中文' }}</button>
      <button type="button" class="tool icon" :aria-label="s.theme[mode]" :title="s.theme[mode]" @click="nextTheme"><component :is="themeIcon" :size="17" /></button>
    </header>

    <main>
      <p v-if="loading" class="state" role="status">{{ s.loading }}</p>
      <div v-else-if="error" class="state" role="alert">
        <p>{{ s.loadError }}</p>
        <button type="button" class="ctl" @click="loadAllData()">{{ s.retry }}</button>
      </div>
      <RouterView v-else />
    </main>

    <SelectionTray v-if="!loading && !error && route.path !== '/next/compare' && route.path !== '/next/method'" />
  </div>
</template>

<style scoped>
.top {
  display: flex; align-items: center; gap: 4px; height: 48px; padding: 0 24px;
  background: var(--bezel); color: var(--bezel-ink);
}
.mark { font-weight: 700; font-size: 16px; margin-right: 20px; letter-spacing: -.01em; }
nav { display: flex; height: 100%; }
.tab { display: inline-flex; align-items: center; gap: 7px; padding: 0 12px; color: var(--bezel-ink-2); border-bottom: 3px solid transparent; border-top: 3px solid transparent; white-space: nowrap; }
.tab:hover { color: var(--bezel-ink); }
.tab.here { color: var(--bezel-ink); font-weight: 600; border-bottom-color: var(--accent); }
.count { min-width: 18px; padding: 0 5px; border-radius: 9px; background: var(--accent); color: var(--accent-ink); font-size: 12px; font-weight: 700; text-align: center; line-height: 18px; }
.grow { flex: 1; }
.date, .old { color: var(--bezel-ink-2); font-size: 13px; padding: 0 10px; white-space: nowrap; }
.old:hover { color: var(--bezel-ink); text-decoration: underline; text-underline-offset: 3px; }
.tool { height: 32px; padding: 0 10px; border-radius: 3px; color: var(--bezel-ink); font-size: 13.5px; }
.tool:hover { background: var(--bezel-line); }
.icon { padding: 0 8px; }
.skip { position: absolute; left: 8px; top: -60px; z-index: 50; padding: 8px 12px; background: var(--accent); color: var(--accent-ink); border-radius: 3px; font-weight: 600; }
.skip:focus { top: 8px; }
.state { padding: 96px 24px; text-align: center; color: var(--ink-3); }
.state p { margin-bottom: 12px; }
@media (max-width: 1019px) { .date { display: none; } }
@media (max-width: 719px) {
  .top { padding: 0 4px 0 12px; height: 46px; gap: 0; }
  .mark { display: none; }
  .old { display: none; }
  .tab { padding: 0 8px; }
  .tab:first-child { padding-left: 4px; }
  .tool { padding: 0 8px; height: 44px; }
}
@media (max-width: 400px) { .tab { font-size: 13.5px; padding: 0 7px; } }
</style>
