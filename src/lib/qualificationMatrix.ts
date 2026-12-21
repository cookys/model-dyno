// Qualification matrix — one row per seat (engine × runner × effort), one column per role.
//
// The feed records administrations, not a grid: several entries can name the same seat and
// role (a re-exam is a second administration). This module is the pure projection the page
// renders: pick ONE entry per (seat, role) by the newest administration date, never prefer a
// pass over a newer failure, and count what is left. Dependency-free on purpose so the
// node:test suite can transpile and run it (same contract as qualificationFeed.ts).

import type { QualificationEntry } from './qualificationFeed'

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
export function buildQualificationMatrix(entries: QualificationEntry[]): MatrixRow[] {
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
        cells: {} as Record<MatrixRole, MatrixCell>,
      }
      for (const role of ROLES) row.cells[role] = { state: 'untested', entry: null, attempts: 0 }
      rows.set(key, row)
    }
    if (!ROLES.includes(entry.role as MatrixRole)) return
    const cell = row.cells[entry.role as MatrixRole]
    cell.attempts += 1
    cell.entry = cell.entry ? pickNewer(cell.entry, entry) : entry
  })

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
}

/** Map from feed.board_cell to {passed, tested, total: 6}. When two rows share a board cell,
 * keep the one with more tested roles. Rows without a board cell are skipped. */
export function passCountByBoardCell(rows: MatrixRow[]): Record<string, BoardCellCount> {
  const best = new Map<string, MatrixRow>()
  for (const row of rows) {
    const cell = row.boardCell
    if (!cell) continue
    const prev = best.get(cell)
    if (!prev || row.tested > prev.tested) best.set(cell, row)
  }
  const out: Record<string, BoardCellCount> = {}
  for (const [cell, row] of best) out[cell] = { passed: row.passed, tested: row.tested, total: ROLES.length }
  return out
}

/** Normalise a cell/board identifier for joining: trim, lowercase, strip a trailing
 * 12-hex digest suffix (`-e2a3369e8986`) that the speed feed appends to display slugs. */
function normalizeCellId(id: string): string {
  return id.trim().toLowerCase().replace(/-[0-9a-f]{12}$/, '')
}

/** The {passed, total} count for a speed row's cell id, or null when no feed board cell
 * matches it. Matching is normalised-equality on the board cell (see normalizeCellId). */
export function boardCellCountForCellId(
  cellId: string | null | undefined,
  counts: Record<string, BoardCellCount>,
): BoardCellCount | null {
  if (!cellId) return null
  const norm = normalizeCellId(cellId)
  for (const [cell, count] of Object.entries(counts)) {
    if (normalizeCellId(cell) === norm) return count
  }
  return null
}