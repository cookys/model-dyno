/** The published data, loaded once. Everything a page shows is derived from this. */
import { ref, shallowRef } from 'vue'
import { loadPublicBundleDashboardFeed, type PublicBundleDashboardProjection } from './publicBundle'
import { loadQualificationFeed, type QualificationFeed } from './qualificationFeed'
import { loadScoreReview, type ScoreReview } from './scoreReview'

export type ReleaseKind = 'vendor' | 'news' | 'hf_created_at' | 'repo_note'

export interface ExamVersionInfo {
  version: string
  label: string
  name: string
  date: string | null
  note: string | null
  n_tasks: number | null
  current: boolean
}

export interface SpeedRecord {
  source_file?: string
  timestamp?: string
  owner?: string
  profile?: string
  hostname?: string
  os_family?: string
  os_version?: string
  cpu_model?: string
  gpu_summary?: string
  gpu_vendor?: string
  ram_gb?: number
  tier?: string
  model_alias?: string
  quant?: string
  engine?: string
  engine_tag?: string
  pp512_tps?: number
  tg128_tps?: number
  test_backend?: string
}

/** Where the deployment came from. Every field is optional: cloud rows carry only links. */
export interface RowProvenance {
  engine?: string
  engine_url?: string
  runtime_context?: string
  weight_format?: string
  weight_source?: string
  weight_source_url?: string
  base_model?: string
  base_model_url?: string
  publisher_url?: string
  operator_url?: string
  harness_url?: string
}

export interface SweCell {
  model: string
  cell?: string
  /** Release date of the model itself (`YYYY-MM-DD` or `YYYY-MM`), as the feed states it.
   * Absent → "not recorded"; never derived from the test date or the model name. */
  model_released?: string
  /** Where the date comes from. `hf_created_at` is the day the weights were uploaded, not an announcement. */
  model_released_kind?: ReleaseKind
  model_released_source?: string
  /**
   * Whether the run's log was searched for answers copied from outside. `not_checked`: the log
   * could not be read. Absent: the feed does not say, and the page says nothing either.
   */
  answer_copy_check?: 'checked' | 'not_checked'
  display?: string
  source?: string
  owner?: string
  profile?: string
  machine?: string
  /** The `machine` value was filled in afterwards from evidence, not recorded during the run. */
  serving_backfilled?: boolean
  publisher?: string
  operator?: string
  harness?: string
  access_label?: string
  comparable?: boolean
  n_graded?: number
  n_passed?: number
  canonical_version?: string | null
  n_canon?: number | null
  n_exam?: number | null
  owed?: number | null
  headline?: number
  integrity?: string
  status_counts?: Record<string, number>
  status_denominator?: number
  suspect_error_count?: number
  suspect_error_rate?: number
  pps?: number
  tok_per_solved?: number
  sec_per_solved?: number
  sec_per_solved_all?: number
  usd_per_solved?: number
  solved_per_hour?: number
  solved_per_hour_pass?: number
  agentic_tok_s?: number
  med_wall?: number
  med_wall_pass?: number
  mean_wall_pass?: number
  fail_wall_share?: number
  maxstep_fail_n?: number
  maxstep_fail_wall_share?: number
  speed_credibility?: {
    verdict?: string
    flags?: string[]
  }
  price_known?: boolean
  /** plan 056: metered | subscription | token_plan | local — the cell's route regime. */
  billing?: string
  provenance?: RowProvenance
  tags?: Record<string, string>
  identity?: {
    access?: string
    canonical_model?: string
  }
  /** ISO timestamp the cell was scored — the "benchmark receipt date" shown in v1 views. */
  scored_at?: string
  /** Experiment role from the producer footing (e.g. 'ab-leg', 'vendor-settings'). */
  run_role?: string
  /** 3-gate credibility block from the producer (plan 017/020): CLEAN / TOOL-USE / CAPPED / INFRA. */
  gates?: CellGates
  /** Number of independent runs folded into this cell (1 for most). */
  n_runs?: number
  /** [min, max] headline across runs when n_runs > 1. */
  headline_range?: [number, number]
  /** Per-task verdicts (task id → PASS/FAIL/ERROR/SKIP) — the 166×34 matrix layer. */
  task_verdicts?: Record<string, string>
}

export interface CellGates {
  infra_pct?: number
  noop_pct?: number
  trunc_pct?: number
  maxstep_pct?: number
  verdict?: string
}

export interface SweMeta {
  current_exam?: string | null
  current_exam_label?: string | null
  current_exam_name?: string | null
  current_exam_n_tasks?: number | null
  n_canon?: number | null
  /** plan 053 SSOT: current exam task count (= n_canon / current_exam_n_tasks). */
  n_exam?: number | null
  comparable_min?: number
  version_aware?: boolean
  exam_versions?: ExamVersionInfo[]
  /** What happens to a run that edited its tests. Shown on the method page when the feed has it. */
  edited_tests_rule?: { en: string; zh: string }
  /** Tasks a person judged instead of the test suite. Listed on the method page when present. */
  hand_judged_tasks?: HandJudgedTask[]
}

export interface HandJudgedTask {
  /** The hashed task id, `t-…`; null when the feed gives it in any other form. */
  task: string | null
  model: string | null
  verdict: 'PASS' | 'FAIL' | null
  reason_en: string | null
  reason_zh: string | null
  date: string | null
}

export const feed = shallowRef<PublicBundleDashboardProjection | null>(null)
/** Role exams come in a file of their own; without it the rest of the site still works. */
export const qualificationFeed = shallowRef<QualificationFeed | null>(null)
/** Also a file of its own, and also optional. */
export const scoreReview = shallowRef<ScoreReview | null>(null)
export const loading = ref(true)
export const error = ref<string | null>(null)

export async function loadAllData() {
  loading.value = true
  error.value = null
  try {
    const [snapshot, roles, review] = await Promise.all([
      loadPublicBundleDashboardFeed(),
      loadQualificationFeed().catch(() => null),
      loadScoreReview().catch(() => null),
    ])
    if (!snapshot.loaded) throw new Error('PublicBundle dashboard snapshot missing')
    qualificationFeed.value = roles
    scoreReview.value = review
    feed.value = snapshot
  } catch (e) {
    feed.value = null
    error.value = e instanceof Error ? e.message : String(e)
  } finally {
    loading.value = false
  }
}
