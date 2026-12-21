// Qualification matrix — one row per seat (engine × runner × effort), one column per role.
//
// The feed records administrations, not a grid: several entries can name the same seat and
// role (a re-exam is a second administration). This module is the pure projection the page
// renders: pick ONE entry per (seat, role) by the newest administration date, never prefer a
// pass over a newer failure, and count what is left. Dependency-free on purpose so the
// node:test suite can transpile and run it (same contract as qualificationFeed.ts).

import type { QualificationEntry, QualificationStrike } from './qualificationFeed'

/** The six roles the matrix shows, in display order. */
export const ROLES = [
  'implementer',
  'reviewer',
  'owner',
  'verification_author',
  'consult',
  'discuss',
] as const

export type MatrixRole = (typeof ROLES)[number]

/** A cell verdict. `untested` is absence of an administration — never "failed". */
export type CellState = 'qualified' | 'failed' | 'untested'

export interface MatrixCell {
  state: CellState
  /** The entry the verdict came from; null when the seat was never administered for this role. */
  entry: QualificationEntry | null
  /** How many feed entries exist for this (seat, role) — a re-exam shows as attempts > 1. */
  attempts: number
}

export interface MatrixRow {
  engine: string
  runner: string
  /** null = legacy seat recorded before effort partitioning; the page labels it, never guesses. */
  effort: string | null
  boardCell: string | null
  /** Number of roles with an administration (tested), out of ROLES.length. */
  tested: number
  passed: number
  failed: number
  /** Newest administration date across the row's entries (null when none carries one).
   * Shared-cell tiebreak (item 4) and the badge tooltip read this. */
  examDate: string | null
  /** True when any entry of this seat is a legacy (舊制) record — marked, not hidden. */
  legacy: boolean
  /** Per-role strike marks (有違規紀錄): a strike names an EXACT seat role (engine × runner ×
   * role × effort — same rule as strikesForEntry), so only the struck roles are marked,
   * never the seat's whole row. Marked, not hidden. */
  struckRoles: MatrixRole[]
  cells: Record<MatrixRole, MatrixCell>
}

/** 'passed' or one of ROLES — what sortRows orders by. */
export type MatrixSortBy = 'passed' | MatrixRole

function seatKey(engine: string, runner: string, effort: string | null): string {
  return `${engine} ${runner} ${effort ?? ''}`
}

/** Newest administration wins; on equal dates the later entry in feed order wins. A newer
 * failure therefore replaces an older pass — and vice versa — status is never preferred.
 * `a` is the current winner, `b` the incoming entry. */
function pickNewer(a: QualificationEntry, b: QualificationEntry): QualificationEntry {
  const da = a.administration.date
  const db = b.administration.date
  if (db === null) return a
  if (da === null) return b
  // newer date wins; equal dates → the later feed entry (b) wins
  return db >= da ? b : a
}

/** One row per seat, six cells each. Entries whose role is not one of ROLES are ignored —
 * they never render a column. Row order is deterministic (engine, runner, effort) so the
 * page and the tests see the same sequence regardless of feed order. */
export function buildQualificationMatrix(
  entries: QualificationEntry[],
  strikes: readonly QualificationStrike[] = [],
): MatrixRow[] {
  const rows = new Map<string, MatrixRow>()
  entries.forEach((entry) => {
    const seat = entry.seat
    const key = seatKey(seat.engine, seat.runner, seat.effort)
    let row = rows.get(key)
    if (!row) {
      row = {
        engine: seat.engine,
        runner: seat.runner,
        effort: seat.effort,
        boardCell: entry.feed.board_cell,
        tested: 0,
        passed: 0,
        failed: 0,
        examDate: null,
        legacy: false,
        struckRoles: [],
        cells: {} as Record<MatrixRole, MatrixCell>,
      }
      for (const role of ROLES) row.cells[role] = { state: 'untested', entry: null, attempts: 0 }
      rows.set(key, row)
    }
    // legacy / strike marks are seat-level facts about the record itself (item 5):
    // read from the fields the feed really has, never invented.
    if (entry.feed.legacy === true) row.legacy = true
    const d = entry.administration.date
    if (d !== null && (row.examDate === null || d > row.examDate)) row.examDate = d
    if (!ROLES.includes(entry.role as MatrixRole)) return
    const cell = row.cells[entry.role as MatrixRole]
    cell.attempts += 1
    cell.entry = cell.entry ? pickNewer(cell.entry, entry) : entry
  })

  // A strike attaches to the EXACT seat (engine × runner × role × effort) — same rule as
  // strikesForEntry in qualificationFeed.ts: a legacy (effort=null) strike belongs to the
  // legacy seat only, an effort-scoped strike never leaks onto a sibling tier, and only the
  // struck ROLE is marked — never the seat's other roles.
  const struck = new Map<string, Set<MatrixRole>>()
  for (const s of strikes) {
    if (!ROLES.includes(s.role as MatrixRole)) continue
    const key = seatKey(s.engine, s.runner, s.effort)
    let roles = struck.get(key)
    if (!roles) {
      roles = new Set<MatrixRole>()
      struck.set(key, roles)
    }
    roles.add(s.role as MatrixRole)
  }
  for (const row of rows.values()) {
    const roles = struck.get(seatKey(row.engine, row.runner, row.effort))
    if (roles) row.struckRoles = ROLES.filter((r) => roles.has(r))
  }

  const out: MatrixRow[] = []
  for (const row of rows.values()) {
    let tested = 0
    let passed = 0
    let failed = 0
    for (const role of ROLES) {
      const cell = row.cells[role]
      if (!cell.entry) continue
      cell.state = cell.entry.status === 'qualified' ? 'qualified' : 'failed'
      tested += 1
      if (cell.entry.status === 'qualified') passed += 1
      else if (cell.entry.status === 'failed') failed += 1
    }
    row.tested = tested
    row.passed = passed
    row.failed = failed
    out.push(row)
  }
  return out.sort((a, b) => seatKey(a.engine, a.runner, a.effort).localeCompare(seatKey(b.engine, b.runner, b.effort)))
}

/** corpus_pass when it is a string like "24/24"; else capability_score as a percent with one
 * decimal; else ''. Never invents a number. */
export function scoreText(entry: QualificationEntry): string {
  const cp = entry.quality && typeof entry.quality.corpus_pass === 'string' ? entry.quality.corpus_pass : null
  if (cp) return cp
  const score = entry.capability_score
  if (typeof score === 'number' && Number.isFinite(score)) return `${(score * 100).toFixed(1)}%`
  return ''
}

/** Verdict rank for role sorting: qualified 0, failed 1, untested 2. */
function verdictRank(state: CellState): number {
  if (state === 'qualified') return 0
  if (state === 'failed') return 1
  return 2
}

/** Sort key for one cell under a role ordering: verdict rank first, then score descending
 * (corpus_pass "passed/total" fraction, else capability_score), then engine name. */
function roleSortValue(cell: MatrixCell): [number, number, string] {
  if (!cell.entry) return [2, -1, '']
  const r = verdictRank(cell.state)
  let score = -1
  const cp = cell.entry.quality && typeof cell.entry.quality.corpus_pass === 'string' ? cell.entry.quality.corpus_pass : null
  if (cp) {
    const m = /^(\d+)\s*\/\s*(\d+)$/.exec(cp)
    if (m) score = Number(m[1]) / Math.max(1, Number(m[2]))
  }
  if (score < 0 && typeof cell.entry.capability_score === 'number' && Number.isFinite(cell.entry.capability_score)) {
    score = cell.entry.capability_score
  }
  return [r, score, cell.entry.seat.engine]
}

/** `passed`: more qualified cells first, then fewer failed, then engine name.
 * A role: qualified, then failed, then untested; inside each by score descending, then engine. */
export function sortRows(rows: MatrixRow[], by: MatrixSortBy): MatrixRow[] {
  const out = rows.slice()
  if (by === 'passed') {
    out.sort((a, b) => b.passed - a.passed || a.failed - b.failed || a.engine.localeCompare(b.engine))
    return out
  }
  out.sort((a, b) => {
    const [ra, sa, ea] = roleSortValue(a.cells[by])
    const [rb, sb, eb] = roleSortValue(b.cells[by])
    return ra - rb || sb - sa || ea.localeCompare(eb)
  })
  return out
}

export interface BoardCellCount {
  passed: number
  tested: number
  total: number
  /** The seat's exam date (administration.date of the winning row), newest-first tiebreak. */
  examDate: string | null
  /** The winning seat's record is a legacy (舊制) record — marked, not hidden. */
  legacy: boolean
  /** Roles of the winning seat that carry a strike (有違規紀錄) — per role, exact seat only. */
  struckRoles: MatrixRole[]
}

/** Tiebreak for two seats sharing one board cell (task item 4):
 * more roles taken wins; on a tie the NON-legacy seat wins; then the latest exam date. */
function seatBeats(a: MatrixRow, b: MatrixRow): boolean {
  if (a.tested !== b.tested) return a.tested > b.tested
  if (a.legacy !== b.legacy) return !a.legacy
  const da = a.examDate
  const db = b.examDate
  if (da === null) return false
  if (db === null) return true
  return da >= db
}

/** Map from feed board cell to the badge counts of ONE seat. When several seats share a
 * board cell: the seat with the most roles taken wins; on a tie the seat that is not a
 * legacy record wins; then the latest exam date. Rows without a board cell — and rows
 * where no role was taken — are skipped: a cell with no exam never shows 0/6. */
export function passCountByBoardCell(rows: MatrixRow[]): Record<string, BoardCellCount> {
  const best = new Map<string, MatrixRow>()
  for (const row of rows) {
    const cell = row.boardCell
    if (!cell || row.tested === 0) continue
    const prev = best.get(cell)
    if (!prev || seatBeats(row, prev)) best.set(cell, row)
  }
  const out: Record<string, BoardCellCount> = {}
  for (const [cell, row] of best) {
    out[cell] = {
      passed: row.passed,
      tested: row.tested,
      total: ROLES.length,
      examDate: row.examDate,
      legacy: row.legacy,
      struckRoles: row.struckRoles,
    }
  }
  return out
}

/** The badge counts for a speed row's exam cell, or null when the row has no `exam_cell`
 * or no feed board cell equals it. EXACT string equality only — no prefix, no case
 * folding, no digest-stripping, no name matching (task item 2). */
export function boardCellCountForExamCell(
  examCell: string | null | undefined,
  counts: Record<string, BoardCellCount>,
): BoardCellCount | null {
  if (!examCell) return null
  return counts[examCell] ?? null
}
