/** Geometry of the trade-off chart: scales, ticks and label places. No model logic in here. */

import { MEASURE_SPECS, type MeasureId } from './modelIndex.ts'

export interface Scale {
  /** Position in pixels; values off the scale are held at the edge. */
  at: (v: number) => number
  /** True when the value lies below the drawn range. */
  below: (v: number) => boolean
  ticks: number[]
}

/** The value most of the field lies above: the lowest tenth is set aside, at least one of five. */
const bulkStart = (sorted: number[]) =>
  sorted[Math.max(sorted.length >= 5 ? 1 : 0, Math.floor(0.1 * sorted.length))] ?? 0

/**
 * Pass rates pile up near the top, so a few very low results would squash everyone else.
 * The scale then starts lower than most, and the few sit on the edge with an arrow.
 */
export function passFloor(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const min = sorted[0] ?? 0
  const bulk = Math.floor(bulkStart(sorted) * 10) / 10
  const floor = min < bulk - 0.1 ? bulk : Math.floor(min * 10) / 10
  return Math.max(0, Math.min(0.9, floor))
}

export function logTicks(lo: number, hi: number, most: number): number[] {
  for (const steps of [[1, 2, 5], [1, 3], [1]]) {
    const out: number[] = []
    for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++) {
      for (const s of steps) {
        const v = s * 10 ** e
        if (v >= lo && v <= hi) out.push(v)
      }
    }
    if (out.length <= most) return out
  }
  return []
}

function dateTicks(lo: number, hi: number, most: number): number[] {
  const months = (t: number) => new Date(t).getUTCFullYear() * 12 + new Date(t).getUTCMonth()
  const span = months(hi) - months(lo)
  const step = [1, 2, 3, 6, 12].find((s) => span / s <= most) ?? 24
  const out: number[] = []
  for (let m = Math.ceil(months(lo) / step) * step; m <= months(hi); m += step) {
    const t = Date.UTC(Math.floor(m / 12), m % 12, 1)
    if (t >= lo && t <= hi) out.push(t)
  }
  return out
}

/** `from` and `to` are pixels; `to` may be smaller (y axis). */
export function makeScale(id: MeasureId, values: number[], from: number, to: number, most: number): Scale {
  const min = Math.min(...values)
  const max = Math.max(...values)
  let lo: number
  let hi: number
  let ticks: number[]
  const log = MEASURE_SPECS[id].scale === 'log'
  if (id === 'pass') {
    lo = passFloor(values)
    hi = 1
    const step = (hi - lo) / 0.1 > most ? 0.2 : 0.1
    ticks = []
    for (let v = 1; v >= lo - 1e-9; v -= step) ticks.push(Math.round(v * 100) / 100)
  } else if (log) {
    lo = min / 1.18
    hi = max * 1.18
    ticks = logTicks(lo, hi, most)
  } else {
    const pad = (max - min || 30 * 864e5) * 0.05
    lo = min - pad
    hi = max + pad
    ticks = dateTicks(lo, hi, most)
  }
  const f = log ? Math.log : (v: number) => v
  const a = f(lo)
  const span = f(hi) - a || 1
  return {
    at: (v) => from + ((f(Math.max(lo, Math.min(hi, v))) - a) / span) * (to - from),
    below: (v) => v < lo,
    ticks,
  }
}

export interface Mark { id: string; x: number; y: number }
export interface Label {
  id: string
  text: string
  x: number
  y: number
  anchor: 'start' | 'end' | 'middle'
  /** Set when the name stands off its mark: draw a thin line from here down to the mark. */
  lead?: { x: number; from: number; to: number }
}

/** Room a text takes, close enough for keeping labels apart. Wide characters count double. */
const textWidth = (text: string) => [...text].reduce((w, c) => w + (c.charCodeAt(0) > 0x2e80 ? 12.5 : 6.6), 0)

interface Rect { l: number; r: number; t: number; b: number }
const hits = (a: Rect, b: Rect) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b

/**
 * Names a few marks without covering other names, other marks or the lines. `paths` are made
 * of horizontal and vertical steps. A name that would hide too much is left out.
 */
export function placeLabels(
  wanted: Array<Mark & { text: string; must?: boolean }>,
  marks: Mark[],
  paths: Array<Array<{ x: number; y: number }>>,
  box: Rect,
): Label[] {
  const taken: Rect[] = []
  const out: Label[] = []
  const steps = paths.flatMap((path) => path.slice(1).map((p, i): Rect => ({
    l: Math.min(p.x, path[i].x) - 1, r: Math.max(p.x, path[i].x) + 1, t: Math.min(p.y, path[i].y) - 1, b: Math.max(p.y, path[i].y) + 1,
  })))
  for (const m of wanted) {
    const w = textWidth(m.text)
    const g = m.must ? 15 : 11 // the letter of a selected model is larger than a dot
    const spots: Array<Pick<Label, 'x' | 'y' | 'anchor' | 'lead'>> = [
      { x: m.x + g, y: m.y + 4, anchor: 'start' },
      { x: m.x - g, y: m.y + 4, anchor: 'end' },
      { x: m.x, y: m.y - g - 2, anchor: 'middle' },
      { x: m.x, y: m.y + g + 9, anchor: 'middle' },
      { x: m.x + 9, y: m.y - g, anchor: 'start' },
      { x: m.x + 9, y: m.y + g + 7, anchor: 'start' },
      { x: m.x - 9, y: m.y - g, anchor: 'end' },
      { x: m.x - 9, y: m.y + g + 7, anchor: 'end' },
      // Further up on a thin line, when the places next to the mark are full.
      ...[g + 13, g + 27, g + 41].flatMap((up) => (['middle', 'end', 'start'] as const).map((anchor) => ({
        x: m.x + { middle: 0, end: 4, start: -4 }[anchor], y: m.y - up, anchor, lead: { x: m.x, from: m.y - up + 4, to: m.y - g + 5 },
      }))),
    ]
    let best: { cost: number; label: Label; rect: Rect } | null = null
    for (const [i, p] of spots.entries()) {
      const l = p.anchor === 'start' ? p.x : p.anchor === 'end' ? p.x - w : p.x - w / 2
      const rect = { l, r: l + w, t: p.y - 11, b: p.y + 3 }
      if (rect.l < box.l || rect.r > box.r || rect.t < box.t || rect.b > box.b) continue
      const lead = p.lead && { l: p.lead.x - 2, r: p.lead.x + 2, t: p.lead.from, b: p.lead.to }
      if (taken.some((t) => hits(t, rect) || (lead && hits(t, lead)))) continue
      // A name on a line must also keep clear of other marks, or it reads as theirs.
      const near = p.lead ? 15 : 6
      const covered = marks.filter((k) => k.id !== m.id && hits(rect, { l: k.x - 6, r: k.x + 6, t: k.y - near, b: k.y + near })).length
      // A line along a name strikes it out; one across it can be read past.
      const crossed = steps.filter((step) => hits(rect, step)).reduce((n, step) => n + (step.r - step.l > step.b - step.t ? 30 : 9), 0)
      const cost = covered * 10 + crossed + i
      if (!best || cost < best.cost) best = { cost, label: { id: m.id, text: m.text, ...p }, rect }
    }
    if (best && (m.must || best.cost < (box.r - box.l < 340 ? 9 : 20))) {
      taken.push(best.rect)
      out.push(best.label)
    }
  }
  return out
}
