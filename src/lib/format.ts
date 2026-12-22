/** Number formats of the /next pages. `null` stays null: the page prints its "not recorded" words, never 0. */

import type { MeasureId } from './modelIndex'

export function formatMeasure(id: MeasureId | 'minutes', v: number | null): string | null {
  if (v === null) return null
  switch (id) {
    case 'pass': return `${Math.round(v * 100)}%`
    case 'solved': return v.toFixed(1)
    case 'toks': return v < 10 ? v.toFixed(1) : String(Math.round(v))
    case 'cost': return `$${v.toFixed(3)}`
    case 'tokens': return v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(Math.round(v))
    case 'weights': return `${v.toFixed(1)} GB`
    case 'released': return new Date(v).toISOString().slice(0, 7)
    case 'minutes': return v.toFixed(1)
  }
}

/** Axis ticks are round numbers: no trailing zeros. */
export function formatTick(id: MeasureId, v: number): string {
  const round = Number(v.toPrecision(2))
  if (id === 'pass' || id === 'released') return formatMeasure(id, v)!
  if (id === 'cost') return `$${round}`
  if (id === 'tokens') return v >= 1000 ? `${round / 1000}k` : String(round)
  return id === 'weights' ? `${round} GB` : String(round)
}

export const formatMonth = (d: string | null): string | null => (d ? d.slice(0, 7) : null)
export const formatTimes = (x: number): string => (x < 10 ? x.toFixed(1) : String(Math.round(x)))
