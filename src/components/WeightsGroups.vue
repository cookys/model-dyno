<script setup lang="ts">
/** Versions of one model's weights, best first, on the tasks they share. */
import IntervalLine from './IntervalLine.vue'
import { RouterLink } from 'vue-router'
import type { WeightsGroup } from '@/lib/findings'
import { formatMeasure, usePage } from '@/lib/ui'

defineProps<{ groups: WeightsGroup[]; /** The rows are models of their own. */ linkRows?: boolean }>()
const { s, modelLink } = usePage()
</script>

<template>
  <div class="groups">
    <section v-for="g in groups" :key="g.id" class="group">
      <h3><RouterLink :to="modelLink(g.id)" class="name reach">{{ g.name }}</RouterLink> <span class="quiet num">{{ s.findings.tasks(g.tasks) }}</span></h3>
      <p class="verdict" :class="{ quiet: !g.behind.length }">{{ g.behind.length ? s.findings.behind(g.behind.join(s.facts.listComma), g.rows.length - g.behind.length > 1) : s.findings.tie }}</p>
      <div v-for="r in g.rows" :key="r.label" class="row num">
        <span class="label"><RouterLink v-if="linkRows" :to="modelLink(r.modelId)" class="link reach">{{ r.label }}</RouterLink><template v-else>{{ r.label }}</template><span class="quiet sub">{{ [formatMeasure('weights', r.gb), s.findings.runs(r.runs)].filter(Boolean).join(s.facts.listComma) }}</span></span>
        <IntervalLine :rate="r.solved / g.tasks" :lo="r.lo" :hi="r.hi" :from="0" :edge="g.rows[0].lo" :muted="g.behind.includes(r.label)" />
        <span class="of"><b>{{ r.solved }}</b>/{{ g.tasks }}</span>
      </div>
    </section>
  </div>
</template>

<style scoped>
@reference '../style.css';
.groups { display: grid; grid-template-columns: repeat(auto-fill, minmax(460px, 1fr)); gap: 20px 48px; margin-top: 14px; }
h3 { font-size: 15px; }
h3 .quiet { margin-left: 6px; font-size: 13px; font-weight: 400; }
.name:hover { text-decoration: underline; text-underline-offset: 3px; }
.verdict { font-size: 13.5px; }
.row { display: grid; grid-template-columns: 176px minmax(0, 1fr) 48px; align-items: center; gap: 12px; min-height: 38px; border-bottom: 1px solid var(--line-2); }
.row:first-of-type { border-top: 1px solid var(--line); margin-top: 6px; }
.label { line-height: 17px; }
.sub { display: block; font-size: 12px; line-height: 15px; }
.of { text-align: right; }
@media (width < theme(--breakpoint-narrow)) { .groups { grid-template-columns: 1fr; } }
@media (pointer: coarse) { .row { min-height: 45px; } }
@media (width < theme(--breakpoint-phone)) { .row { grid-template-columns: 148px minmax(0, 1fr) 44px; } }
</style>
