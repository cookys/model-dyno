<script setup lang="ts">
/**
 * Two measures against each other, one mark per model, the same models as the table.
 * Filled = own hardware, hollow = cloud. When an axis is a speed the two get separate lines,
 * because a local speed and a cloud speed are not the same kind of number.
 */
import { computed, ref } from 'vue'
import { useElementSize, useMediaQuery, useWindowSize } from '@vueuse/core'
import { RouterLink } from 'vue-router'
import { MEASURES, MEASURE_SPECS, buildPlot, type MeasureId, type ModelRow, type PlotPoint } from '@/lib/modelIndex'
import { makeScale, placeLabels } from '@/lib/plotLayout'
import { SLOT_LETTERS, formatMeasure, formatMonth, formatTick, hoveredId, placeNoted, setupWords, usePage } from '@/lib/ui'

const props = defineProps<{ rows: ModelRow[] }>()
const { state, s, patch, modelLink, slotOf, slotOfModel, isFull, toggle } = usePage()

const frame = ref<HTMLElement | null>(null)
/** A finger gets a note with a button in it: it needs more height. */
const coarse = useMediaQuery('(pointer: coarse)')
const { width } = useElementSize(frame, { width: 500, height: 400 })
const { height: screen } = useWindowSize()
const W = computed(() => Math.max(280, Math.round(width.value)))
/** As tall as the screen allows with its legend, so it stays whole beside the table. */
const H = computed(() => (W.value < 420 ? 360 : Math.round(Math.max(320, Math.min(460, screen.value - 540)))))
const box = computed(() => ({ l: 46, r: W.value - 14, t: 16, b: H.value - 26 }))

const plot = computed(() => buildPlot(props.rows, state.value.x, state.value.y))
const sx = computed(() => makeScale(state.value.x, plot.value.points.map((p) => p.x), box.value.l + 12, box.value.r - 6, W.value < 460 ? 5 : 7))
const sy = computed(() => makeScale(state.value.y, plot.value.points.map((p) => p.y), box.value.b - 10, box.value.t + 4, 7))

interface Drawn {
  p: PlotPoint
  id: string
  x: number
  y: number
  slot: number | null
  /** The model is selected with another setup than this one: drawn hollow. */
  kin: boolean
  below: boolean
  local: boolean
}
const drawn = computed<Drawn[]>(() => plot.value.points.map((p) => ({
  p,
  id: p.row.model.id,
  x: sx.value.at(p.x),
  y: sy.value.at(p.y),
  slot: slotOf(p.row) ?? slotOfModel.value.get(p.row.model.id) ?? null,
  kin: slotOf(p.row) === null && slotOfModel.value.has(p.row.model.id),
  below: sy.value.below(p.y) || sx.value.below(p.x),
  local: p.row.setup.place === 'local',
})).sort((a, b) => Number(a.slot !== null) - Number(b.slot !== null) || Number(a.p.frontier) - Number(b.p.frontier)))
const byId = computed(() => new Map(drawn.value.map((d) => [d.id, d])))

const lines = computed(() => plot.value.frontiers.map((f) => {
  const worseX = MEASURE_SPECS[state.value.x].better === 'high' ? Math.min : Math.max
  const worseY = MEASURE_SPECS[state.value.y].better === 'high' ? Math.max : Math.min
  const path: Array<{ x: number; y: number }> = []
  for (const p of f.points.map((q) => ({ x: sx.value.at(q.x), y: sy.value.at(q.y) }))) {
    const last = path[path.length - 1]
    if (last) path.push({ x: worseX(p.x, last.x), y: worseY(p.y, last.y) })
    path.push(p)
  }
  return { place: f.place, path, d: path.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join('') }
}))

const labels = computed(() => {
  // Names get their place in this order: selected models, then from the top of the chart down.
  const want = drawn.value.filter((d) => d.slot !== null || d.p.frontier)
    .sort((a, b) => Number(b.slot !== null) - Number(a.slot !== null) || a.y - b.y || b.x - a.x)
  return placeLabels(
    want.map((d) => ({ id: d.id, x: d.x, y: d.y, text: d.p.row.model.name, must: d.slot !== null })),
    drawn.value,
    lines.value.map((l) => l.path),
    { l: box.value.l + 2, r: box.value.r + 10, t: box.value.t - 14, b: box.value.b },
  )
})

/** On a line, but without room for a name in the drawing: named below it. */
const unnamed = computed(() => drawn.value.filter((d) => d.p.frontier && !labels.value.some((l) => l.id === d.id)).sort((a, b) => a.x - b.x))

/** 95% interval of the selected models, along whichever axis shows the pass rate. */
const whiskers = computed(() => drawn.value.filter((d) => d.slot !== null).flatMap((d) => {
  const { lo, hi } = d.p.row.result
  const out: Array<{ id: string; slot: number; x1: number; x2: number; y1: number; y2: number }> = []
  if (state.value.y === 'pass') out.push({ id: `${d.id}y`, slot: d.slot!, x1: d.x, x2: d.x, y1: sy.value.at(lo), y2: sy.value.at(hi) })
  else if (state.value.x === 'pass') out.push({ id: `${d.id}x`, slot: d.slot!, x1: sx.value.at(lo), x2: sx.value.at(hi), y1: d.y, y2: d.y })
  return out
}))

// --- pointer, touch and keys -------------------------------------------------
const inside = ref(false)
const active = computed(() => (hoveredId.value ? byId.value.get(hoveredId.value) ?? null : null))

function nearest(e: PointerEvent | MouseEvent): Drawn | null {
  const r = (e.currentTarget as Element).getBoundingClientRect()
  const px = e.clientX - r.left
  const py = e.clientY - r.top
  let best: Drawn | null = null
  let gap = 30
  for (const d of drawn.value) {
    const g = Math.hypot(d.x - px, d.y - py)
    if (g < gap) { gap = g; best = d }
  }
  return best
}
function move(e: PointerEvent) {
  inside.value = true
  hoveredId.value = nearest(e)?.id ?? null
}
function leave() {
  inside.value = false
  hoveredId.value = null
}
function click(e: MouseEvent) {
  const d = nearest(e)
  // A finger has no hover: the first tap shows the numbers, the button in the note selects.
  if (d && (e as PointerEvent).pointerType !== 'touch') toggle(d.p.row)
}
/** Reached with the keyboard: start at the best trade-off, so there is a name to read at once. */
function focus(e: FocusEvent) {
  if (hoveredId.value || !(e.currentTarget as Element).matches(':focus-visible')) return
  inside.value = true
  hoveredId.value = drawn.value.filter((d) => d.p.frontier).sort((a, b) => a.y - b.y || b.x - a.x)[0]?.id ?? null
}
function key(e: KeyboardEvent) {
  const steps: Record<string, [axis: 'x' | 'y', by: number]> = { ArrowRight: ['x', 1], ArrowLeft: ['x', -1], ArrowUp: ['y', -1], ArrowDown: ['y', 1] }
  const step = steps[e.key]
  if (step) {
    e.preventDefault()
    inside.value = true
    const order = [...drawn.value].sort((a, b) => a[step[0]] - b[step[0]] || a.id.localeCompare(b.id))
    const at = order.findIndex((d) => d.id === hoveredId.value)
    hoveredId.value = order[at < 0 ? 0 : Math.max(0, Math.min(order.length - 1, at + step[1]))]?.id ?? null
  } else if ((e.key === 'Enter' || e.key === ' ') && active.value && e.target === e.currentTarget) {
    e.preventDefault()
    toggle(active.value.p.row)
  } else if (e.key === 'Escape') leave()
}

const tip = computed(() => {
  const d = active.value
  if (!d || !inside.value) return null
  const { row } = d.p
  const measures = [...new Set<MeasureId>([state.value.y, state.value.x])]
  return {
    d,
    row,
    how: setupWords(row.setup, s.value).join(s.value.facts.listComma),
    where: placeNoted(row.setup, s.value),
    lines: measures.map((m) => ({
      name: s.value.measures[m],
      value: formatMeasure(m, row.readings[m].value),
      extra: m === 'pass' ? `${row.result.passed}/${row.result.graded}, 95%: ${Math.round(row.result.lo * 100)}-${Math.round(row.result.hi * 100)}%` : null,
    })),
    style: {
      left: `${Math.max(0, Math.min(W.value - 236, d.x < W.value / 2 ? d.x + 16 : d.x - 252))}px`,
      top: `${Math.max(0, Math.min(H.value - (coarse.value ? 184 : 128), d.y - 40))}px`,
    },
  }
})
const spoken = computed(() => (tip.value ? `${tip.value.row.model.name}. ${tip.value.lines.map((l) => `${l.name} ${l.value}`).join(', ')}` : ''))

const arrow = (m: MeasureId, axis: 'x' | 'y') => (MEASURE_SPECS[m].better === 'high' ? (axis === 'x' ? '→' : '↑') : axis === 'x' ? '←' : '↓')
const left = computed(() => {
  const list = plot.value.notPlotted
  return [
    { why: s.value.chart.why.ranked, rows: list.filter((n) => n.row.standing === 'ranked') },
    { why: s.value.chart.why.other, rows: list.filter((n) => n.row.standing !== 'ranked') },
  ].filter((g) => g.rows.length)
})
const setAxis = (axis: 'x' | 'y', e: Event) => patch({ [axis]: (e.target as HTMLSelectElement).value as MeasureId })
</script>

<template>
  <section class="chart" :aria-label="s.chart.title">
    <div class="axis">
      <select class="ctl plain pick" :aria-label="s.chart.y" :value="state.y" @change="setAxis('y', $event)">
        <option v-for="m in MEASURES" :key="m" :value="m">{{ s.measures[m] }}</option>
      </select>
      <span class="better">{{ arrow(state.y, 'y') }} {{ s.chart.better }}</span>
      <span class="keys">
        <span><svg width="11" height="11" aria-hidden="true"><circle cx="5.5" cy="5.5" r="4.5" fill="var(--ink)" /></svg>{{ s.place.local }}</span>
        <span><svg width="11" height="11" aria-hidden="true"><circle cx="5.5" cy="5.5" r="3.9" fill="none" stroke="var(--ink)" stroke-width="1.8" /></svg>{{ s.place.cloud }}</span>
      </span>
    </div>

    <div ref="frame" class="frame" :style="{ height: `${H}px` }">
      <svg
        v-if="plot.points.length" :width="W" :height="H" tabindex="0" role="application"
        :aria-label="`${s.chart.aria(s.measures[state.x], s.measures[state.y], plot.points.length)} ${s.chart.hint}`"
        @pointermove="move" @pointerdown="move" @pointerleave="$event.pointerType !== 'touch' && leave()" @click="click" @keydown="key" @focus="focus" @blur="leave"
      >
        <g class="grid">
          <line v-for="t in sy.ticks" :key="`y${t}`" :x1="box.l" :x2="box.r" :y1="sy.at(t)" :y2="sy.at(t)" />
          <line v-for="t in sx.ticks" :key="`x${t}`" :x1="sx.at(t)" :x2="sx.at(t)" :y1="box.t" :y2="box.b" />
        </g>
        <g class="tick num">
          <text v-for="t in sy.ticks" :key="`y${t}`" :x="box.l - 8" :y="sy.at(t) + 4" text-anchor="end">{{ formatTick(state.y, t) }}</text>
          <text v-for="t in sx.ticks" :key="`x${t}`" :x="sx.at(t)" :y="box.b + 17" text-anchor="middle">{{ formatTick(state.x, t) }}</text>
        </g>
        <path v-for="l in lines" :key="l.place ?? 'all'" :d="l.d" class="front" :class="{ cloud: l.place === 'cloud' }" />
        <line v-for="w in whiskers" :key="w.id" :x1="w.x1" :x2="w.x2" :y1="w.y1" :y2="w.y2" :stroke="`var(--slot-${w.slot})`" stroke-width="2" opacity=".55" />
        <circle v-if="active" :cx="active.x" :cy="active.y" r="13" fill="var(--accent)" />
        <g v-for="d in drawn" :key="d.id">
          <template v-if="d.slot !== null">
            <rect :x="d.x - 10" :y="d.y - 10" width="20" height="20" rx="4" fill="var(--page)" />
            <rect :x="d.x - 8" :y="d.y - 8" width="16" height="16" rx="2.5" :fill="d.kin ? 'var(--page)' : `var(--slot-${d.slot})`" :stroke="`var(--slot-${d.slot})`" stroke-width="2" />
            <text :x="d.x" :y="d.y + 4.4" text-anchor="middle" class="letter" :fill="d.kin ? 'var(--ink)' : `var(--slot-ink-${d.slot})`">{{ SLOT_LETTERS[d.slot] }}</text>
          </template>
          <path v-else-if="d.below" :d="`M${d.x - 5} ${d.y - 3}h10l-5 8z`" :fill="d.local ? 'var(--mark)' : 'var(--page)'" stroke="var(--mark)" stroke-width="1.6" />
          <circle
            v-else-if="d.local" :cx="d.x" :cy="d.y" r="5.5" stroke="var(--page)" stroke-width="1.5"
            :fill="d.p.frontier ? 'var(--ink)' : 'var(--mark)'"
          />
          <circle v-else :cx="d.x" :cy="d.y" r="4.4" fill="var(--page)" :stroke="d.p.frontier ? 'var(--ink)' : 'var(--mark)'" stroke-width="1.9" />
        </g>
        <template v-for="l in labels" :key="`${l.id}-lead`"><line v-if="l.lead" :x1="l.lead.x" :x2="l.lead.x" :y1="l.lead.from" :y2="l.lead.to" class="lead" /></template>
        <text v-for="l in labels" :key="l.id" :x="l.x" :y="l.y" :text-anchor="l.anchor" class="name">{{ l.text }}</text>
        <text v-if="active && !inside && !labels.some((l) => l.id === active!.id)" :x="active.x < W / 2 ? active.x + 17 : active.x - 17" :y="active.y + 4" :text-anchor="active.x < W / 2 ? 'start' : 'end'" class="name hot">{{ active.p.row.model.name }}</text>
      </svg>
      <p v-else class="nothing">{{ s.chart.nothing }}</p>

      <div v-if="tip" class="tip" :style="tip.style">
        <RouterLink :to="modelLink(tip.row.model.id)" class="title" tabindex="-1">{{ tip.row.model.name }}</RouterLink>
        <p v-for="l in tip.lines" :key="l.name" class="num"><span>{{ l.name }}</span> <b>{{ l.value }}</b> <span v-if="l.extra">({{ l.extra }})</span></p>
        <p class="dim">{{ tip.how }}</p>
        <p class="dim">{{ tip.where }}{{ s.facts.listComma }}{{ formatMonth(tip.row.result.date) ?? s.notRecorded }}</p>
        <button type="button" class="touch" :disabled="tip.d.slot === null && isFull" @click="toggle(tip.row)">{{ tip.d.slot === null ? s.page.add : s.tray.remove(tip.row.model.name) }}</button>
      </div>
      <span class="sr" aria-live="polite">{{ spoken }}</span>
    </div>

    <div class="axis below">
      <span class="better">{{ arrow(state.x, 'x') === '←' ? `← ${s.chart.better}` : `${s.chart.better} →` }}</span>
      <select class="ctl plain pick" :aria-label="s.chart.x" :value="state.x" @change="setAxis('x', $event)">
        <option v-for="m in MEASURES" :key="m" :value="m">{{ s.measures[m] }}</option>
      </select>
    </div>

    <p class="legend">
      <span><svg width="26" height="10" aria-hidden="true"><path d="M1 8H9V2H25" class="front" :class="{ cloud: lines.length === 1 && lines[0].place === 'cloud' }" /></svg>{{ lines.length > 1 ? s.chart.frontierOf.local : s.chart.frontier }}</span>
      <span v-if="lines.length > 1"><svg width="26" height="10" aria-hidden="true"><path d="M1 8H9V2H25" class="front cloud" /></svg>{{ s.chart.frontierOf.cloud }}</span>
      <span v-if="drawn.some((d) => d.kin)">{{ s.chart.kin }}</span>
      <span v-if="drawn.some((d) => d.below)">{{ s.chart.below }}</span>
      <span v-if="whiskers.length">{{ s.chart.interval }}</span>
    </p>

    <p v-if="unnamed.length" class="also names">{{ s.chart.alsoOnLine }}{{ s.facts.colon }}<template v-for="(d, i) in unnamed" :key="d.id">{{ i ? s.facts.listComma : '' }}<RouterLink :to="modelLink(d.id)" class="link nowrap" @pointerenter="hoveredId = d.id" @pointerleave="hoveredId = null" @focus="hoveredId = d.id" @blur="hoveredId = null">{{ d.p.row.model.name }}</RouterLink></template></p>

    <details v-if="plot.notPlotted.length" class="left">
      <summary>{{ s.chart.notPlotted(plot.notPlotted.length) }}</summary>
      <p v-for="g in left" class="names" :key="g.why"><b>{{ g.why }}:</b> <template v-for="(n, i) in g.rows" :key="n.row.model.id"><RouterLink :to="modelLink(n.row.model.id)" class="link nowrap">{{ n.row.model.name }}</RouterLink>{{ i < g.rows.length - 1 ? ', ' : '' }}</template></p>
    </details>
  </section>
</template>

<style scoped>
@reference '../style.css';
.axis { display: flex; align-items: center; gap: 4px; height: var(--tap); }
.below { justify-content: flex-end; margin-top: 2px; }
.pick { font-weight: 600; font-size: 14px; }
.axis .pick:first-child { margin-left: -6px; }
.better { color: var(--ink-3); font-size: 12.5px; white-space: nowrap; }
.keys { margin-left: auto; display: flex; gap: 12px; font-size: 12.5px; color: var(--ink-2); }
.keys span { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; }
.frame { position: relative; }
svg { display: block; touch-action: pan-y; }
.frame > svg { cursor: pointer; }
.grid line { stroke: var(--line-2); }
.tick text { fill: var(--ink-3); font-size: 12px; }
.front { fill: none; stroke: var(--ink); stroke-width: 1.5; }
.front.cloud { stroke-dasharray: 5 3; }
.name { fill: var(--ink); font-size: 12.5px; font-weight: 500; paint-order: stroke; stroke: var(--page); stroke-width: 3.5px; stroke-linejoin: round; pointer-events: none; }
.name.hot { font-weight: 600; }
.lead { stroke: var(--mark); }
.letter { font-size: 13px; font-weight: 700; pointer-events: none; }
.nothing { padding: 120px 0; text-align: center; color: var(--ink-3); }
.tip { position: absolute; z-index: 5; width: 236px; padding: 9px 11px; background: var(--bezel); color: var(--bezel-ink); border-radius: 3px; font-size: 13px; line-height: 1.4; pointer-events: none; }
.dark .tip { border: 1px solid var(--bezel-line); }
.tip > .title { font-size: 14.5px; font-weight: 600; }
.tip span, .tip .dim { color: var(--bezel-ink-2); }
.touch { display: none; }
@media (pointer: coarse) {
  .tip { pointer-events: auto; }
  .tip > .title { display: flex; align-items: center; min-height: 44px; margin: -9px 0 -6px; font-size: 16px; text-decoration: underline; text-decoration-color: var(--bezel-ink-2); text-underline-offset: 3px; }
  .left p { max-height: none; }
  .touch { display: block; width: 100%; margin-top: 8px; height: 44px; border-radius: 3px; background: var(--accent); color: var(--accent-ink); font-weight: 600; }
}
.legend { display: flex; flex-wrap: wrap; gap: 3px 16px; margin-top: 6px; font-size: 12.5px; color: var(--ink-2); }
.legend span { display: inline-flex; align-items: center; gap: 6px; }
.also { margin-top: 6px; font-size: 13px; }
.left { margin-top: 10px; font-size: 13px; }
.left summary { cursor: pointer; font-weight: 600; }
.left p { margin-top: 6px; line-height: 1.6; max-height: 168px; overflow-y: auto; }
.left p b { font-weight: 600; }
</style>
