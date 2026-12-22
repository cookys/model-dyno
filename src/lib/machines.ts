/** Test machines: which one a result ran on, how much memory it has, and what fits in it. */

import type { SweCell } from './store'
import type { FleetMachine } from './publicBundle'

export function machineVramGb(m: FleetMachine): number | null {
  return m.vram_pool_gb ?? m.vram_total_gb ?? m.vram_per_gpu_gb ?? null
}

/** Owner/OS noise tokens that don't identify hardware (`box-linux` and `box` are one machine). */
const GENERIC_NAME_TOKENS = new Set(['cookys', 'linux', 'windows', 'wsl', 'main'])

function nameTokens(name: string): string[] {
  return name
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t && !GENERIC_NAME_TOKENS.has(t))
}

/**
 * Join a cell's stamped machine name to the fleet row. Exact profile/alias
 * match first; otherwise token containment: results carry short names, while the
 * machine list adds the system to them.
 */
export function machineForCell(
  cell: Pick<SweCell, 'machine' | 'profile'>,
  machines: FleetMachine[],
): FleetMachine | null {
  const key = (cell.machine ?? '').toLowerCase().trim()
  if (!key || key === '?') return null
  for (const m of machines) {
    if (m.profile.toLowerCase() === key) return m
    if (m.aliases.some((a) => a.toLowerCase() === key)) return m
  }
  const want = nameTokens(key)
  if (!want.length) return null
  for (const m of machines) {
    const have = new Set([m.profile, ...m.aliases].flatMap(nameTokens))
    if (want.every((t) => have.has(t))) return m
  }
  return null
}

/** Share of the memory the weights may take; the rest is for the context. */
export const KV_HEADROOM_FRACTION = 0.85

export function weightsFitBudget(weightsGb: number | null | undefined, budgetGb: number): boolean {
  if (weightsGb == null) return false
  if (!Number.isFinite(budgetGb)) return true
  return weightsGb <= budgetGb * KV_HEADROOM_FRACTION
}
