<script setup lang="ts">
/** What the experiments say about claims, weights, settings, speculative decoding and long context. */
import { computed, watchEffect } from 'vue'
import { RouterLink } from 'vue-router'
import JumpList from '@/components/JumpList.vue'
import ScoreReview from '@/components/ScoreReview.vue'
import WeightsGroups from '@/components/WeightsGroups.vue'
import { controlledPairs, modifiedGroups, quantGroups, ratioAt, specRows, type ControlledPair, type SpecRow } from '@/lib/findings'
import { tidyMachine } from '@/lib/modelIndex'
import { recordedText } from '@/lib/recordedText'
import { feed, scoreReview } from '@/lib/store'
import { modelIndex, usePage } from '@/lib/ui'

const { lang, s, linkTo, modelLink } = usePage()
const t = computed(() => s.value.findings)
const say = (en: string | null, zh: string | null = null) => recordedText(en, lang.value, zh)

const claims = computed(() => feed.value?.findings ?? [])
const quants = computed(() => quantGroups(modelIndex.value))
const changed = computed(() => modifiedGroups(modelIndex.value))
const pairs = computed(() => controlledPairs(modelIndex.value, feed.value?.cells ?? [], feed.value?.modelRegistry ?? []))
const beyond = computed(() => pairs.value.pairs.filter((p) => !p.tied).length)
const spec = computed(() => specRows(feed.value?.specDecodeFindings ?? []))
const specGroups = computed(() => [
  { title: t.value.specTasks, rows: spec.value.tasks },
  { title: t.value.specTokens, rows: spec.value.tokens },
].filter((g) => g.rows.length))
const depth = computed(() => feed.value?.depthFindings ?? [])

const sections = computed(() => [
  { id: 'score-review', label: s.value.review.title, on: scoreReview.value },
  { id: 'claims', label: t.value.claimsTitle, on: claims.value.length },
  { id: 'quantizations', label: t.value.quantTitle, on: quants.value.length },
  { id: 'weights', label: t.value.baseTitle, on: changed.value.length },
  { id: 'settings', label: t.value.pairsTitle, on: pairs.value.pairs.length },
  { id: 'speculative', label: t.value.specTitle, on: specGroups.value.length },
  { id: 'context', label: t.value.depthTitle, on: depth.value.length },
].filter((x) => x.on))

function side(p: ControlledPair, v: string): string {
  if (p.axis === 'effort') return s.value.effortWord(v)
  if (p.axis === 'thinking') return s.value.thinking[v] ?? v
  if (p.axis === 'drafter' && v === 'none') return s.value.draftNone
  return v || t.value.standard
}
const speedWords = (x: number | null) => (x === null ? null : Math.abs(x - 1) < 0.1 ? t.value.even : t.value.times(x.toFixed(2)))

/** The slowest run on record sets the scale, so nothing is cut off. */
const LOW = 0.15
const bar = (x: number) => {
  const at = ratioAt(x, LOW) * 100
  return { left: `${Math.min(at, 50)}%`, width: `${Math.abs(at - 50)}%` }
}
const specWords = (r: SpecRow) => [r.machine, say(r.workload)].filter(Boolean).join(s.value.facts.listComma)
watchEffect(() => { document.title = `${t.value.title} | ${s.value.site}` })
</script>

<template>
  <div class="findings">
    <h1>{{ t.title }}</h1>
    <p class="quiet">{{ t.intro }}</p>
    <JumpList :items="sections" :label="t.title" />

    <section v-if="scoreReview" id="score-review" tabindex="-1">
      <h2>{{ s.review.title }}</h2>
      <ScoreReview :review="scoreReview" />
    </section>

    <section v-if="claims.length" id="claims" tabindex="-1">
      <h2>{{ t.claimsTitle }}</h2>
      <details v-for="f in claims" :key="f.id" class="claim">
        <summary>
          <span class="head">{{ say(f.title_en, f.title_zh) }}</span>
          <span class="said"><span class="tag">{{ t.claim }}</span>{{ say(f.claim_en, f.claim_zh) }}</span>
        </summary>
        <div class="body">
          <p><span class="tag">{{ t.measured }}</span>{{ say(f.measured_en, f.measured_zh) }}</p>
          <table v-if="f.evidence.length" class="num">
            <tbody><tr v-for="(e, i) in f.evidence" :key="i"><th scope="row">{{ say(e.metric) }}</th><td>{{ say(e.value) }}</td><td class="quiet">{{ say(e.detail) }}</td></tr></tbody>
          </table>
          <dl>
            <div v-if="f.conditions"><dt>{{ t.conditions }}</dt><dd>{{ say(f.conditions) }}</dd></div>
            <div v-if="f.caveat_en"><dt>{{ t.limits }}</dt><dd>{{ say(f.caveat_en) }}</dd></div>
            <div v-if="f.repro_en"><dt>{{ t.repro }}</dt><dd>{{ say(f.repro_en) }}</dd></div>
            <div v-if="f.date"><dt>{{ s.rolesPage.date }}</dt><dd class="num">{{ f.date }}</dd></div>
          </dl>
        </div>
      </details>
    </section>

    <section v-if="quants.length" id="quantizations" tabindex="-1">
      <h2>{{ t.quantTitle }}</h2>
      <p class="quiet help">{{ t.quantHelp }}</p>
      <WeightsGroups :groups="quants" />
    </section>

    <section v-if="changed.length" id="weights" tabindex="-1">
      <h2>{{ t.baseTitle }}</h2>
      <p class="quiet help">{{ t.baseHelp }}</p>
      <WeightsGroups :groups="changed" link-rows />
    </section>

    <section v-if="pairs.pairs.length" id="settings" tabindex="-1">
      <h2>{{ t.pairsTitle }}</h2>
      <p class="take">{{ beyond ? t.pairsSome(beyond, pairs.pairs.length) : t.pairsNone(pairs.pairs.length) }}</p>
      <p class="quiet help">{{ t.pairsHelp }}<template v-if="pairs.engineBuilds">{{ t.builds(pairs.engineBuilds) }}</template></p>
      <table class="list num pairs">
        <thead><tr><th scope="col">{{ t.pairAxis }}</th><th scope="col">{{ t.pairModel }}</th><th scope="col">{{ t.pairFirst }}</th><th scope="col">{{ t.pairSecond }}</th><th scope="col">{{ t.pairResult }}</th><th scope="col">{{ t.pairSpeed }}</th><th scope="col">{{ t.pairExam }}</th></tr></thead>
        <tbody>
          <tr v-for="(p, i) in pairs.pairs" :key="i">
            <th scope="row" class="wide">{{ t.axis[p.axis] }}</th>
            <td><RouterLink :to="modelLink(p.id)" class="link reach">{{ p.name }}</RouterLink></td>
            <td :data-label="t.pairFirst"><b>{{ p.a.passed }}/{{ p.a.graded }}</b> <span class="nowrap">{{ side(p, p.a.value) }}</span></td>
            <td :data-label="t.pairSecond"><b>{{ p.b.passed }}/{{ p.b.graded }}</b> <span class="nowrap">{{ side(p, p.b.value) }}</span></td>
            <td class="gap" :class="p.tied ? 'quiet tied' : 'big'">{{ p.tied ? t.inNoise : t.beyond }}</td>
            <td :data-label="t.pairSpeed"><template v-if="speedWords(p.speed)">{{ speedWords(p.speed) }}</template><span v-else class="none">{{ s.notRecorded }}</span></td>
            <td :data-label="t.pairExam">{{ p.exam.label }}</td>
          </tr>
        </tbody>
      </table>
    </section>

    <section v-if="specGroups.length" id="speculative" tabindex="-1">
      <h2>{{ t.specTitle }}</h2>
      <p class="quiet help">{{ t.specHelp }}</p>
      <div v-for="g in specGroups" :key="g.title" class="spec">
        <div class="axis"><h3>{{ g.title }}</h3><span class="ends quiet" aria-hidden="true"><span>{{ t.slower }}</span><span class="num">{{ t.times('1') }}</span><span>{{ t.faster }}</span></span></div>
        <div v-for="(r, i) in g.rows" :key="i" class="ratio">
          <div class="what"><b>{{ r.target }}</b>{{ s.facts.listComma }}{{ r.method }}<span class="quiet sub">{{ specWords(r) }}</span></div>
          <div class="track" aria-hidden="true"><span class="one" /><span class="bar" :class="{ slow: r.speedup < 1 }" :style="bar(r.speedup)" /></div>
          <div class="val num" :class="{ slow: r.speedup < 1 }">{{ t.times(r.speedup.toFixed(2)) }}</div>
          <div class="note quiet">{{ say(r.note) }}</div>
        </div>
      </div>
    </section>

    <section v-if="depth.length" id="context" tabindex="-1">
      <h2>{{ t.depthTitle }}</h2>
      <p class="quiet help">{{ t.depthHelp }} <RouterLink :to="linkTo('/speed')" class="link">{{ t.toSpeed }}</RouterLink></p>
      <table class="list num">
        <thead><tr><th scope="col">{{ t.depthMeasure }}</th><th scope="col">{{ t.depthConfig }}</th><th scope="col">{{ t.depthContext }}</th><th scope="col">{{ t.depthStreams }}</th><th scope="col">{{ t.depthValue }}</th><th scope="col"><span class="sr">{{ t.limits }}</span></th></tr></thead>
        <tbody>
          <tr v-for="(d, i) in depth" :key="i">
            <th scope="row" class="wide">{{ t.depth[d.metric ?? ''] ?? d.metric }}<span v-if="t.depthState[d.state ?? '']" class="quiet">{{ s.facts.listComma }}{{ t.depthState[d.state ?? ''] }}</span></th>
            <td :data-label="t.depthConfig">{{ say(d.config) }}<span class="quiet sub">{{ d.machine && tidyMachine(d.machine) }}</span></td>
            <td :data-label="t.depthContext"><template v-if="d.context">{{ d.context / 1000 }}K</template><span v-else class="none">{{ s.notRecorded }}</span></td>
            <td :data-label="t.depthStreams">{{ d.concurrency }}</td>
            <td :data-label="t.depthValue"><b>{{ d.value }}</b> {{ t.depthUnit[d.metric ?? ''] }}</td>
            <td class="quiet wide">{{ say(d.note) }}</td>
          </tr>
        </tbody>
      </table>
    </section>
  </div>
</template>

<style scoped>
@reference '../style.css';
.findings { max-width: 1120px; margin: 0 auto; padding: 18px var(--gutter) 64px; }
section { margin-top: 34px; scroll-margin-top: calc(var(--stick) + 12px); }
section:focus { outline: none; }
.help { margin-top: 2px; font-size: 13.5px; }
.take { margin-top: 4px; font-weight: 600; }
.sub { display: block; font-size: 12.5px; }

.claim { border-bottom: 1px solid var(--line-2); }
.claim:first-of-type { margin-top: 8px; border-top: 1px solid var(--ink); }
.claim summary { position: relative; display: block; padding: 10px 28px 11px 0; cursor: pointer; }
.claim summary::after { content: ''; position: absolute; right: 8px; top: 18px; width: 7px; height: 7px; border: solid var(--ink-3); border-width: 0 1.5px 1.5px 0; transform: rotate(45deg); }
.claim[open] summary::after { top: 22px; transform: rotate(225deg); }
.claim summary:hover .head { text-decoration: underline; text-underline-offset: 3px; }
.head { display: block; font-size: 15.5px; font-weight: 600; }
.said { display: block; margin-top: 1px; color: var(--ink-2); }
.tag { margin-right: 8px; color: var(--ink-3); font-size: 12.5px; }
.body { max-width: 860px; padding: 2px 0 20px; }
.body table { width: 100%; margin: 12px 0; border-collapse: collapse; }
.body th, .body td { padding: 5px 14px 5px 0; border-top: 1px solid var(--line-2); text-align: left; vertical-align: top; font-weight: 400; }
.body th { width: 30%; }
.body td:nth-child(2) { width: 30%; font-weight: 600; }
.body dl > div { display: grid; grid-template-columns: 112px minmax(0, 1fr); gap: 14px; margin-top: 5px; font-size: 13.5px; }
.body dt { color: var(--ink-3); }

.list { width: 100%; margin-top: 10px; border-collapse: separate; border-spacing: 0; font-size: 13.5px; }
.list th, .list td { padding: 7px 14px 7px 0; border-bottom: 1px solid var(--line-2); text-align: left; vertical-align: top; font-weight: 400; }
.list thead th { padding-top: 0; border-bottom-color: var(--ink); color: var(--ink-2); font-size: 13px; font-weight: 500; }
.list .big, .list b { font-weight: 600; }

.spec { margin-top: 16px; }
.axis, .ratio { display: grid; grid-template-columns: 340px minmax(0, 1fr) 62px 300px; gap: 16px; align-items: center; }
.axis { align-items: end; padding-bottom: 5px; border-bottom: 1px solid var(--ink); }
.ends { display: flex; justify-content: space-between; font-size: 12.5px; }
.ratio { min-height: 42px; padding: 4px 0; border-bottom: 1px solid var(--line-2); }
.what { line-height: 18px; }
.what b { font-weight: 600; }
.track { position: relative; align-self: stretch; }
.one { position: absolute; left: 50%; top: -4px; bottom: -5px; border-left: 1px solid var(--mark); }
.bar { position: absolute; top: 50%; height: 8px; margin-top: -4px; background: var(--ink); }
.bar.slow { background: var(--fail); }
.val { font-size: 15px; font-weight: 600; text-align: right; }
.val.slow { color: var(--fail); }
.note { font-size: 12.5px; line-height: 16px; }
@media (width >= theme(--breakpoint-narrow)) and (pointer: coarse) { .pairs tbody :is(th, td) { height: 46px; padding-top: 13px; } }
@media (width < theme(--breakpoint-narrow)) {
  .axis, .ratio { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 62px; gap: 4px 16px; }
  .ratio .note { grid-column: 1 / -1; }
  .list, .list tbody { display: block; }
  .list thead { display: none; }
  .list tr { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 4px 14px; padding: 10px 0; border-bottom: 1px solid var(--line-2); }
  .list th, .list td { padding: 0; border: 0; }
  .list tbody th { font-weight: 600; }
  .list .wide { grid-column: 1 / -1; }
  .pairs .wide, .pairs .wide + td { grid-column: span 2; }
  .pairs .gap { order: 1; grid-column: 1 / -1; }
  .list td[data-label]::before { content: attr(data-label); display: block; color: var(--ink-3); font-size: 12px; }
}
@media (width < theme(--breakpoint-phone)) {
  .said .tag, .body p .tag { display: block; }
  .body th, .body td, .body td:nth-child(2) { display: block; width: auto; padding: 0; border: 0; }
  .body tr { display: block; padding: 7px 0; border-top: 1px solid var(--line-2); }
  .body dl > div { grid-template-columns: 1fr; gap: 0; margin-top: 9px; }
  .axis, .ratio { grid-template-columns: minmax(0, 1fr) 62px; gap: 4px 12px; }
  .axis h3, .what { grid-column: 1 / -1; }
  .ratio { padding: 9px 0; }
  .track { min-height: 20px; }
  .one { top: 0; bottom: 0; }
  .list tr { grid-template-columns: 1fr 1fr; }
  .pairs tr { grid-template-columns: 1fr 1fr 68px 46px; gap: 4px 10px; }
}
</style>
