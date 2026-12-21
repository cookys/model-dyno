/**
 * Exam version selection for Ranking / Pick-for-me boards.
 * Pure helpers — no Vue — so unit tests can exercise the defaulting rules.
 */

export type ExamVersionPick = {
  version: string
  current?: boolean
}

export type ExamPickCell = {
  canonical_version?: string | null
  comparable?: boolean | null
  owed?: number | null
  n_graded?: number | null
  model?: string | null
  profile?: string | null
  machine?: string | null
  identity?: { canonical_model?: string | null } | null
}

/**
 * Minimum rankable folded rows an exam needs to be a usable default Ranking board.
 * Keep in sync with tests/ranking-default-exam.test.mjs:15 (MIN_GRADED) and :104 (>= 50);
 * that test is frozen and cannot import these, so the numbers are duplicated by definition.
 */
export const MIN_RANKABLE_ROWS = 50
export const MIN_GRADED_FOR_RANK = 8

/**
 * Distinct models rankable in exam `v` (comparable, nothing owed, enough graded).
 * Inline on purpose: the gate test loads this file standalone (no imports), so
 * classifyCell / groupByCanonicalModel are unavailable; the fold key mirrors
 * canonicalFoldKey (identity.canonical_model, else per-row model/profile/machine).
 */
export function rankableCount(v: string, cells: readonly ExamPickCell[]): number {
  const keys = new Set<string>()
  for (const c of cells) {
    if (c.canonical_version !== v || c.comparable !== true) continue
    if ((c.owed ?? 0) > 0) continue
    if ((c.n_graded ?? MIN_GRADED_FOR_RANK) < MIN_GRADED_FOR_RANK) continue
    const canon = c.identity?.canonical_model?.trim().toLowerCase()
    keys.add(canon ? `canonical:${canon}` : `row:${c.model ?? ''}|${c.profile ?? ''}|${c.machine ?? ''}`)
  }
  return keys.size
}

export function orderedExamVersions<T extends ExamVersionPick>(versions: T[]): T[] {
  if (!versions.length) return []
  const current = versions.find((v) => v.current)
  if (!current) return versions
  return [current, ...versions.filter((v) => v.version !== current.version)]
}

/**
 * Default exam for Ranking / Pick-for-me.
 * Explicit ?exam= wins. Otherwise prefer a version that still has full-exam
 * (comparable) rows — a newly marked current_exam that only carries subset
 * receipts must not empty the default ranking board.
 */
export function pickSelectedExam(
  query: string | null,
  versions: ExamVersionPick[],
  currentExam: string | null | undefined,
  cells?: readonly ExamPickCell[] | null,
): string | null {
  const candidate = query && query.trim() ? query.trim() : null
  if (candidate && versions.some((v) => v.version === candidate)) {
    return candidate
  }

  const versionSet = new Set(versions.map((v) => v.version))
  if (cells?.length) {
    const fullCounts = new Map<string, number>()
    for (const c of cells) {
      const v = c.canonical_version
      if (!v || !versionSet.has(v) || c.comparable !== true) continue
      fullCounts.set(v, (fullCounts.get(v) || 0) + 1)
    }
    if (fullCounts.size) {
      // Previous-complete-exam fallback: a freshly rolled-over current exam that
      // still owes most tasks ranks ~1 row; fall back to the nearest earlier exam
      // (registry order is chronological) that clears MIN_RANKABLE_ROWS.
      const curVer = (currentExam && versionSet.has(currentExam) ? currentExam : null)
        || versions.find((v) => v.current)?.version || null
      if (curVer && rankableCount(curVer, cells) < MIN_RANKABLE_ROWS) {
        const idx = versions.findIndex((v) => v.version === curVer)
        for (let i = idx - 1; i >= 0; i--) {
          if (rankableCount(versions[i].version, cells) >= MIN_RANKABLE_ROWS) return versions[i].version
        }
      }
      if (currentExam && fullCounts.has(currentExam)) return currentExam
      const marked = versions.find((v) => v.current && fullCounts.has(v.version))
      if (marked) return marked.version
      let best: string | null = null
      let bestN = -1
      for (const v of versions) {
        const n = fullCounts.get(v.version) || 0
        if (n > bestN) {
          best = v.version
          bestN = n
        }
      }
      if (best) return best
    }
  }

  const current = currentExam && versions.find((v) => v.version === currentExam)
    ? currentExam
    : versions.find((v) => v.current)?.version || null

  if (current) return current

  if (versions.length) return versions[0].version
  return null
}

export function isArchivedExam(selected: string | null, currentExam: string | null | undefined): boolean {
  if (!selected) return false
  if (!currentExam) return false
  return selected !== currentExam
}
