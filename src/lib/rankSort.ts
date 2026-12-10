/**
 * Pure sorting helpers for the V1 Rank table.
 *
 * Rules:
 * - Default sort is `score` descending (Wilson CI lower bound, matching the
 *   leaderboard's conservative ranking).
 * - Missing / null / non-finite values ALWAYS sort last, in both ascending and
 *   descending directions (including unpriced cells where `priceKnown !== true`).
 * - Ties break deterministically by `rankScore` desc, pass rate desc, then
 *   canonical model name asc so row order never jitters across renders.
 */

export type RankSortKey =
  | 'model'
  | 'score'
  | 'time'
  | 'solvedPerHour'
  | 'tokPerSolved'
  | 'usdPerSolved'
  | 'date'

export type SortDir = 'asc' | 'desc'

export interface SortableRankRow {
  canonical: string
  passed: number
  graded: number
  rankScore: number
  medWallMin: number | null
  solvedPerHour: number | null
  tokPerSolved: number | null
  usdPerSolved: number | null
  priceKnown: boolean
  scoredAt: string | null
}

/** First-click default direction for each sortable column. */
export const DEFAULT_RANK_SORT_DIR: Record<RankSortKey, SortDir> = {
  model: 'asc',
  score: 'desc',
  time: 'asc',
  solvedPerHour: 'desc',
  tokPerSolved: 'asc',
  usdPerSolved: 'asc',
  date: 'desc',
}

export function nextRankSort(
  currentKey: RankSortKey,
  currentDir: SortDir,
  clickedKey: RankSortKey,
): { key: RankSortKey; dir: SortDir } {
  if (clickedKey === currentKey) {
    return { key: currentKey, dir: currentDir === 'asc' ? 'desc' : 'asc' }
  }
  return { key: clickedKey, dir: DEFAULT_RANK_SORT_DIR[clickedKey] }
}

function finiteOrNull(v: number | null | undefined): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

function stringOrNull(v: string | null | undefined): string | null {
  if (typeof v !== 'string') return null
  const trimmed = v.trim()
  return trimmed.length ? trimmed : null
}

function passRate(r: SortableRankRow): number {
  return r.graded > 0 ? r.passed / r.graded : -1
}

function tieBreak(a: SortableRankRow, b: SortableRankRow): number {
  const scoreDiff = b.rankScore - a.rankScore
  if (scoreDiff !== 0) return scoreDiff
  const rateDiff = passRate(b) - passRate(a)
  if (rateDiff !== 0) return rateDiff
  return a.canonical.toLowerCase().localeCompare(b.canonical.toLowerCase())
}

function compareNullableNumber(
  av: number | null,
  bv: number | null,
  dir: SortDir,
): number {
  if (av === null && bv === null) return 0
  if (av === null) return 1
  if (bv === null) return -1
  return dir === 'asc' ? av - bv : bv - av
}

function compareNullableString(
  av: string | null,
  bv: string | null,
  dir: SortDir,
): number {
  if (av === null && bv === null) return 0
  if (av === null) return 1
  if (bv === null) return -1
  const cmp = av.localeCompare(bv)
  return dir === 'asc' ? cmp : -cmp
}

function numericSortValue(row: SortableRankRow, key: Exclude<RankSortKey, 'model' | 'date'>): number | null {
  switch (key) {
    case 'score':
      return finiteOrNull(row.rankScore)
    case 'time':
      return finiteOrNull(row.medWallMin)
    case 'solvedPerHour':
      return finiteOrNull(row.solvedPerHour)
    case 'tokPerSolved':
      return finiteOrNull(row.tokPerSolved)
    case 'usdPerSolved':
      return row.priceKnown ? finiteOrNull(row.usdPerSolved) : null
  }
}

export function sortRankRows<T extends SortableRankRow>(
  rows: readonly T[],
  key: RankSortKey,
  dir: SortDir,
): T[] {
  return [...rows].sort((a, b) => {
    let cmp = 0
    if (key === 'model') {
      cmp = compareNullableString(
        stringOrNull(a.canonical)?.toLowerCase() ?? null,
        stringOrNull(b.canonical)?.toLowerCase() ?? null,
        dir,
      )
    } else if (key === 'date') {
      cmp = compareNullableString(
        stringOrNull(a.scoredAt),
        stringOrNull(b.scoredAt),
        dir,
      )
    } else {
      cmp = compareNullableNumber(
        numericSortValue(a, key),
        numericSortValue(b, key),
        dir,
      )
    }
    return cmp !== 0 ? cmp : tieBreak(a, b)
  })
}
