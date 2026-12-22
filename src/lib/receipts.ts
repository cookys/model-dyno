/**
 * Receipts: one result with everything that is known about how it was run, joined to the
 * registry row of its weights. The basis for telling setups apart and for matched pairs.
 */

import type { SweCell } from './store'
import type { RegistryModel } from './publicBundle'
import { cellAxesOf, normalizedAlias, slugCoreOfCell, type CellAxes } from './cellAxes.ts'

export { cellAxesOf, slugCoreOfCell }

export function publisherOfRepo(hfRepo: string | null | undefined): string | null {
  if (!hfRepo) return null
  const org = hfRepo.split('/')[0]?.trim()
  return org || null
}

// ---------------------------------------------------------------------------
// Registry join (cell display_slug embeds the registry alias)
// ---------------------------------------------------------------------------

/**
 * Join a cell to its weight checkpoint: the producer's display_slug embeds the
 * registry alias (`results-<cell>-<Alias>-<hash>`), so longest-contained-alias
 * wins. Cloud cells have no local weights and return null — by design.
 */
export function registryModelForCell(
  cell: Pick<SweCell, 'cell' | 'profile' | 'display'>,
  registry: RegistryModel[],
): RegistryModel | null {
  const hay = `${cell.cell ?? ''} ${cell.profile ?? ''}`
  if (!hay.trim()) return null
  let best: RegistryModel | null = null
  let bestLen = 0
  for (const m of registry) {
    const needle = normalizedAlias(m.alias)
    if (needle.length > bestLen && hay.includes(needle)) {
      best = m
      bestLen = needle.length
    }
  }
  return best
}

// ---------------------------------------------------------------------------
// Variant receipts for one canonical model
// ---------------------------------------------------------------------------

export interface VariantReceipt {
  cell: SweCell
  registry: RegistryModel | null
  axes: CellAxes
  publisher: string | null
  /** Rankable capability cell vs experiment leg (A/B, prequal, partial). */
  rankable: boolean
}

/**
 * Experiment-leg roles per the producer's tag vocabulary (scripts/eval/README):
 * `vendor-settings` is the headline run, `candidate` is a standard evaluation
 * run, while `ab-leg`/`probe` vary sampling and `control`/`prequal` are
 * experiment scaffolding — visible in receipts, never ranked.
 */
const EXPERIMENT_ROLES = new Set(['ab-leg', 'probe', 'control', 'prequal', 'partial'])

export function isRankableCell(
  cell: Pick<SweCell, 'comparable' | 'run_role'>,
): boolean {
  if (cell.comparable !== true) return false
  return cell.run_role == null || !EXPERIMENT_ROLES.has(cell.run_role)
}

export function variantReceiptsForModel(
  canonical: string,
  cells: SweCell[],
  registry: RegistryModel[],
): VariantReceipt[] {
  const key = canonical.toLowerCase().trim()
  const mine = cells.filter((c) => {
    const cm = (c.identity?.canonical_model ?? c.model ?? '').toLowerCase()
    return cm === key
  })
  return mine.map((cell) => {
    const reg = registryModelForCell(cell, registry)
    const axes = cellAxesOf(cell, reg)
    return {
      cell,
      registry: reg,
      axes,
      publisher: reg ? publisherOfRepo(reg.hf_repo) : null,
      rankable: isRankableCell(cell),
    }
  })
}

/** Wilson lower bound (95%) of a result's pass rate, from its own counts: the ranking key. */
export function wilsonLowOf(
  cell: Pick<SweCell, 'headline' | 'n_passed' | 'n_graded'>,
): number {
  const n = cell.n_graded ?? 0
  if (n <= 0) return cell.headline ?? 0
  const p = cell.n_passed != null ? cell.n_passed / n : (cell.headline ?? 0)
  const z = 1.96
  const z2 = z * z
  const centre = p + z2 / (2 * n)
  const margin = z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n)
  return Math.max(0, (centre - margin) / (1 + z2 / n))
}
