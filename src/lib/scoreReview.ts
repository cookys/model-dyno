/** The reviewed score table: a file of its own, written once by the data producer and not recomputed here. */

export type ReviewReason = 'too_few' | 'unverifiable' | 'other_exam' | 'counts_differ' | 'no_record'
export type MissingWhy = 'task_changed' | 'not_taken' | 'not_counted'

export interface ReviewRow {
  model: string
  /** Equal scores share a group. null: not ranked. */
  group: number | null
  passed: number
  /** The count this site showed before, where the review found another. */
  published_before: number | null
  graded: number
  /** Without the tasks whose grading tests could be read before answering. */
  passed_without_seen8: number
  passed_seen8: number
  passed_shared9: number
  passed_other25: number
  unverifiable_other25: number | null
  standing: 'ranked' | 'unranked'
  ranked_by_old_rule: boolean
  reasons: ReviewReason[]
  thinking: 'on' | 'off' | 'low' | 'high' | 'max' | null
  quant: string | null
  quant_is_current_service: boolean
  runner: string
  /** How each passed task was checked again. null: the exam record was not found. */
  split: { verified: number; partly: number; shared9: number; unverifiable: number; not_needed: number; not_scanned: number } | null
  runs: { kind: 'once' } | { kind: 'several'; records: number; same_setup: number; used: string } | { kind: 'unknown'; same_setup: number }
  missing: Array<{ task_id: string; why: MissingWhy }>
  /** Passed tasks where the log shows the reference solution was read. */
  read_solution: number
  /** `not_covered`: taken with our own runner, which this check did not look at. */
  log_check: 'complete' | 'incomplete' | 'not_covered'
}

export interface ScoreReview {
  schema: string
  reviewed: string
  tasks: number
  seen_tasks: number
  shared_tasks: number
  min_graded: number
  totals: {
    models: number; ranked: number; groups: number; ranked_by_old_rule: number; passed: number
    not_needed: number; verified: number; partly: number; unverifiable: number
    once: number; several: number; missing_one: number; missing_one_task_changed: number
    unranked_why: Partial<Record<ReviewReason, number>>
  }
  rows: ReviewRow[]
}

export const SCORE_REVIEW_SCHEMA = 'model-dyno.score-review.v1'
export const SCORE_REVIEW_URL = './public-bundles/score-review.json'

/** By group, then by name: inside a group the order says nothing. Models without a group keep the order of the file. */
export function reviewRows(review: ScoreReview): { ranked: ReviewRow[]; unranked: ReviewRow[] } {
  return {
    ranked: review.rows.filter((r) => r.group !== null).sort((a, b) => a.group! - b.group! || (a.model < b.model ? -1 : 1)),
    unranked: review.rows.filter((r) => r.group === null),
  }
}

/** null when the file is not published: the page then leaves the section out. */
export async function loadScoreReview(url = SCORE_REVIEW_URL): Promise<ScoreReview | null> {
  const res = await fetch(url, { cache: 'no-cache' })
  if (!res.ok) return null
  const raw = (await res.json()) as ScoreReview
  return raw?.schema === SCORE_REVIEW_SCHEMA ? raw : null
}
