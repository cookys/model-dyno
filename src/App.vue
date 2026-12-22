<script setup lang="ts">
/** The frame: header, page, selection tray, footer. */
import { computed, nextTick, onMounted, watch } from 'vue'
import { RouterLink, RouterView } from 'vue-router'
import { Monitor, Moon, Sun } from 'lucide-vue-next'
import { mode } from '@/lib/theme'
import { error, loadAllData, loading } from '@/lib/store'
import { locale, modelIndex, usePage } from '@/lib/ui'
import SelectionTray from '@/components/SelectionTray.vue'

const { route, router, state, lang, s, patch, linkTo, chosen } = usePage()

const PAGES = [['/', 'explore'], ['/compare', 'compare'], ['/roles', 'roles'], ['/findings', 'findings'], ['/method', 'method']] as const
/** Picking models only makes sense where models are listed. */
const picking = computed(() => ['/', '/roles'].includes(route.path) || route.path.startsWith('/model/'))
const generatedAt = computed(() => modelIndex.value.generatedAt)

const THEMES = ['auto', 'light', 'dark'] as const
const themeIcon = computed(() => ({ auto: Monitor, light: Sun, dark: Moon })[mode.value])
function nextTheme() {
  mode.value = THEMES[(THEMES.indexOf(mode.value) + 1) % THEMES.length]
}

// The language belongs in the address: a shared link opens in the language it was sent in.
onMounted(async () => {
  await router.isReady()
  if (!state.value.lang) void router.replace({ query: { ...route.query, lang: lang.value } })
})
watch(lang, (l) => {
  document.documentElement.lang = l === 'zh' ? 'zh-Hant-TW' : 'en'
  if (locale.value !== l) locale.value = l
}, { immediate: true })
// `at` names a section of the page: an old address can point into the page that took it over.
watch([() => route.path, () => route.query.at, loading], async ([path, at], [was]) => {
  if (path !== was) window.scrollTo(0, 0)
  await nextTick()
  if (typeof at === 'string' && !loading.value) setTimeout(() => document.getElementById(at)?.scrollIntoView(), 60)
}, { immediate: true })
</script>

<template>
  <div class="nx" :lang="lang === 'zh' ? 'zh-Hant-TW' : 'en'">
    <a class="skip" href="#models" @click.prevent="($event.target as HTMLElement).ownerDocument.getElementById('models')?.focus()">{{ s.skip }}</a>
    <header class="bezel top">
      <RouterLink :to="linkTo('/')" class="mark">{{ s.site }}</RouterLink>
      <nav>
        <RouterLink v-for="[path, id] in PAGES" :key="path" :to="linkTo(path)" class="tab" :class="{ here: route.path === path }" :aria-current="route.path === path ? 'page' : undefined" :aria-label="s.nav[id]">
          <span class="long">{{ s.nav[id] }}</span><span class="short">{{ s.navShort[id] }}</span><span v-if="id === 'compare' && chosen.length" class="count num">{{ chosen.length }}</span>
        </RouterLink>
      </nav>
      <span class="grow" />
      <span v-if="generatedAt" class="date num">{{ s.dataOf(generatedAt.slice(0, 10)) }}</span>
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

    <SelectionTray v-if="!loading && !error && picking" />

    <footer class="foot">
      <RouterLink :to="linkTo('/speed')" class="link">{{ s.footer.speed }}</RouterLink>
      <a class="link" href="./public-bundles/index.json">{{ s.footer.data }}</a>
      <a class="link" href="https://github.com/cookys/model-dyno">{{ s.footer.code }}</a>
      <span v-if="generatedAt" class="num">{{ s.dataOf(generatedAt.slice(0, 10)) }}</span>
    </footer>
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
.date { color: var(--bezel-ink-2); font-size: 13px; padding: 0 10px; white-space: nowrap; }
.short { display: none; }
.tool { flex: none; white-space: nowrap; height: 32px; padding: 0 10px; border-radius: 3px; color: var(--bezel-ink); font-size: 13.5px; }
.tool:hover { background: var(--bezel-line); }
.icon { padding: 0 8px; }
.skip { position: absolute; left: 8px; top: -60px; z-index: 50; padding: 8px 12px; background: var(--accent); color: var(--accent-ink); border-radius: 3px; font-weight: 600; }
.skip:focus { top: 8px; }
.state { padding: 96px 24px; text-align: center; color: var(--ink-3); }
.state p { margin-bottom: 12px; }
.foot { display: flex; flex-wrap: wrap; gap: 6px 24px; padding: 18px 24px 22px; border-top: 1px solid var(--line); color: var(--ink-3); font-size: 13px; }
.foot > span { margin-left: auto; }
@media (max-width: 1019px) { .date { display: none; } }
@media (max-width: 719px) {
  .top { padding: 0 2px 0 6px; height: 46px; gap: 0; }
  .mark, .long { display: none; }
  .short { display: inline; }
  nav { overflow-x: auto; scrollbar-width: none; }
  .tab { position: relative; padding: 0 7px; font-size: 14px; }
  .count { position: absolute; top: 2px; right: -3px; min-width: 15px; padding: 0 3px; font-size: 11px; line-height: 15px; }
  .tool { padding: 0 6px; height: 44px; }
  .foot { padding: 18px 16px 22px; gap: 12px 22px; font-size: 14px; }
  .foot > span { margin-left: 0; }
}
</style>
