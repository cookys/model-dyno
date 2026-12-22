import { computed, ref } from 'vue'
import {
  loadPublicBundleDashboardFeed,
  type DepthFinding,
  type ConcurrencyRecord,
  type Finding,
  type FleetMachine,
  type RegistryModel,
  type RunConfig,
  type SpecDecodeFinding,
} from './publicBundle'
import { loadQualificationFeed, type QualificationFeed } from './qualificationFeed'   // plan 065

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

export interface AgencyBlock {
  noop_pct?: number | null
  n_eligible?: number
  noop_count?: number
  infra_pct?: number | null
  budget_pct?: number | null
  cap_pct?: number | null
  verdict?: string
  flags?: string[]
}

/** Producer-supplied deployment provenance for a cell (llm-playground
 * `cell-identity.toml` → feed entry). When present it is the source of truth;
 * the name-regex tables in modelProvenance.ts are only a fallback for rows whose
 * feed predates it. Every field optional: cloud rows carry only the *_url links. */
export interface RowProvenance {
  engine?: string
  engine_url?: string
  runtime_context?: string
  weight_format?: string
  weight_path?: string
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
  /** The qualification board cell name this exam belongs to (feed entry `exam_cell`).
   * The speed page joins it to the qualification matrix board cell by EXACT string
   * equality — never derived from the display label or the cell id. Absent → the
   * row has no known board cell and shows no qualification badge. */
  exam_cell?: string
  /** Release date of the model itself (`YYYY-MM-DD` or `YYYY-MM`), as the feed states it.
   * Absent → "not recorded"; never derived from the test date or the model name. */
  model_released?: string
  display?: string
  source?: string
  owner?: string
  profile?: string
  machine?: string
  /** The `machine` value was filled in afterwards from evidence, not recorded during the run. */
  serving_backfilled?: boolean
  /** The RAW host text bench records (`speed_records[].profile`) were collected
   * under, for rows whose `machine` label was corrected afterwards. Absent →
   * `machine` is what the bench side joins on. Grouping and board names always
   * use `machine`; only the bench join / bench-side lookups use this. */
  bench_machine?: string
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
  headline_ci?: [number, number]
  capability_est?: number
  capability_est_ci?: [number, number]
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
  // agency / no-op credibility dim — is a low score the model, env, or tools?
  agency?: AgencyBlock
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

export interface SharedSweCell {
  model: string
  owner?: string
  harness?: string
  machine?: string
  /** See SweCell.serving_backfilled. */
  serving_backfilled?: boolean
  /** See SweCell.bench_machine. */
  bench_machine?: string
  profile?: string
  n_graded?: number
  n_passed?: number
  headline?: number
  headline_ci?: [number, number]
  capability_est?: number
  capability_est_ci?: [number, number]
  comparable?: boolean
  suspect_error_count?: number
  suspect_error_rate?: number
  integrity?: string
  status_counts?: Record<string, number>
  status_denominator?: number
}

export interface NormCell {
  model: string
  source: string
  n_passed: number
  n_graded: number
  n_on_set: number
  comparable?: boolean
  frozen?: boolean
  coverage?: number
  pass_rate: number
  ci: [number, number]
  publisher?: string
  operator?: string
  harness?: string
  access_label?: string
  identity?: {
    access?: string
    canonical_model?: string
  }
  tags?: Record<string, string>
  display?: string
  cell?: string
  // plan 053 (optional pass-through)
  owed?: number | null
  n_exam?: number | null
  n_canon?: number | null
}

export interface NormIndex {
  cells: NormCell[]
  n_tasks: number
  task_set: string
  // plan 023 P4: NORM verdicts are id-matched, NOT version-pinned (the p4c matrices predate
  // per-task versioning). normalize-bench emits this as structured state so the board can warn
  // that a repaired-verifier task may reuse a stale cloud verdict here.
  version_aware?: boolean
  current_exam?: string | null
  stale_risk?: { version_pinned: boolean; reason: string }
  // plan 053 run-class (optional; UI falls back to n_tasks + 0.9·N)
  comparable_min?: number
  n_exam?: number
  n_canon?: number
}

export interface CompCell {
  model: string
  publisher?: string
  operator?: string
  harness?: string
  access_label?: string
  machine?: string
  /** See SweCell.serving_backfilled. */
  serving_backfilled?: boolean
  /** See SweCell.bench_machine. */
  bench_machine?: string
  provenance?: RowProvenance
  cell: string
  source: string
  comparable?: boolean
  frozen?: boolean
  acc: number
  ci_lo: number
  ci_hi: number
  passed: number
  n: number
  sec_per_solved?: number
  sec_per_solved_all?: number
  solved_per_hour?: number
  solved_per_hour_all?: number
  solved_per_hour_pass?: number
  med_wall?: number
  med_wall_pass?: number
  mean_wall_pass?: number
  fail_wall_share?: number
  maxstep_fail_n?: number
  maxstep_fail_wall_s?: number
  maxstep_fail_wall_share?: number
  speed_credibility?: {
    verdict?: string
    flags?: string[]
    fail_wall_share?: number | null
    maxstep_fail_n?: number | null
  }
  agentic_tok_s?: number
  tok_per_solved?: number
  tok_per_solved_pass?: number
  tok_per_solved_all?: number
  med_in_tok?: number
  raw_tok_s?: number
  raw_latency_s?: number
  billing?: string
  plan?: string
  score?: number
  cost_per_solved?: number
  identity?: {
    access?: string
    canonical_model?: string
  }
  tags?: Record<string, string>
  display?: string
  integrity?: string
  status_counts?: Record<string, number>
  status_denominator?: number
  suspect_error_count?: number
  suspect_error_rate?: number
  trunc_pct?: number
  maxstep_pct?: number
  // agency / no-op credibility — is a low score the model, the env, or the tools? (same shape
  // the SWE scorecard renders; emitted by competitiveness.py via footing.agency_block)
  agency?: AgencyBlock
  owed?: number | null
  n_exam?: number | null
  n_canon?: number | null
}

export interface CompIndex {
  cells: CompCell[]
  exam?: string
  comparable_min?: number
  n_exam?: number
  n_canon?: number
}

export interface DomainCell {
  cell: string
  model?: string | null
  backend?: string | null
  n: number
  frozen?: boolean
  by_domain: Record<string, { passed: number; n: number; acc: number | null }>
}
export interface DomainIndex {
  exam?: string
  comparable_min?: number
  domains: string[]
  cells: DomainCell[]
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
}

function finiteNumber(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}

function stringOrNull(v: unknown): string | null {
  return typeof v === 'string' ? v : null
}

export function sanitizeDomainIndex(raw: unknown): DomainIndex {
  const obj = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {}
  const domains = Array.isArray(obj.domains)
    ? obj.domains.filter((d): d is string => typeof d === 'string')
    : []
  const domainSet = new Set(domains)
  const cells = Array.isArray(obj.cells)
    ? obj.cells
      .filter((c): c is Record<string, unknown> => !!c && typeof c === 'object')
      .map((c) => {
        const byDomainRaw = c.by_domain && typeof c.by_domain === 'object'
          ? c.by_domain as Record<string, unknown>
          : {}
        const by_domain: DomainCell['by_domain'] = {}
        for (const [domain, statRaw] of Object.entries(byDomainRaw)) {
          if (domainSet.size && !domainSet.has(domain)) continue
          if (!statRaw || typeof statRaw !== 'object') continue
          const stat = statRaw as Record<string, unknown>
          const acc = stat.acc
          by_domain[domain] = {
            passed: finiteNumber(stat.passed),
            n: finiteNumber(stat.n),
            acc: typeof acc === 'number' && Number.isFinite(acc) ? acc : null,
          }
        }
        return {
          cell: String(c.cell ?? ''),
          model: stringOrNull(c.model),
          backend: stringOrNull(c.backend),
          n: finiteNumber(c.n),
          by_domain,
        }
      })
      .filter((c) => c.cell)
    : []
  return {
    exam: stringOrNull(obj.exam) ?? undefined,
    comparable_min: typeof obj.comparable_min === 'number' && Number.isFinite(obj.comparable_min)
      ? obj.comparable_min
      : undefined,
    domains,
    cells,
  }
}

export const records = ref<SpeedRecord[]>([])
export const generatedAt = ref<string | null>(null)
export const nowMs = ref<number>(Date.now())
export const sweCells = ref<SweCell[]>([])
export const sweMeta = ref<SweMeta | null>(null)
export const publicBundleFeedLoaded = ref<boolean>(false)
export const publicBundleRecords = ref<SpeedRecord[]>([])
export const publicBundleSweCells = ref<SweCell[]>([])
export const publicBundleSweMeta = ref<SweMeta | null>(null)
export const publicBundleSharedCells = ref<SharedSweCell[]>([])
export const publicBundleNorm = ref<NormIndex | null>(null)
export const publicBundleComp = ref<CompIndex | null>(null)
export const publicBundleDomainIndex = ref<DomainIndex | null>(null)
export const speedRecords = ref<SpeedRecord[]>([])
export const speedComp = ref<CompIndex | null>(null)
export const dashboardRecords = computed<SpeedRecord[]>(() => speedRecords.value)
export const scorecardSweCells = computed<SweCell[]>(() => publicBundleSweCells.value)
export const scorecardSweMeta = computed<SweMeta | null>(() => publicBundleSweMeta.value)
export const compatibilityFallbackActive = computed<boolean>(() => false)
const selectedExamQuery = ref<string | null>(null)
export const sharedCells = ref<SharedSweCell[]>([])
export const norm = ref<NormIndex | null>(null)
export const comp = ref<CompIndex | null>(null)
export const domainIndex = ref<DomainIndex | null>(null)
export const dashboardSharedCells = computed<SharedSweCell[]>(() => publicBundleSharedCells.value)
export const dashboardNorm = computed<NormIndex | null>(() => publicBundleNorm.value)
export const dashboardComp = computed<CompIndex | null>(() => publicBundleComp.value)
export const dashboardSpeedComp = computed<CompIndex | null>(() => speedComp.value)
export const dashboardDomainIndex = computed<DomainIndex | null>(() => publicBundleDomainIndex.value)
// Real snapshot sections (plan 060 data layer) — everything v1 comparison views derive from.
export const fleetMachines = ref<FleetMachine[]>([])
export const modelRegistry = ref<RegistryModel[]>([])
export const runConfigs = ref<RunConfig[]>([])
export const findings = ref<Finding[]>([])
export const depthFindings = ref<DepthFinding[]>([])
export const specDecodeFindings = ref<SpecDecodeFinding[]>([])
export const concurrencyRecords = ref<ConcurrencyRecord[]>([])
/** Task id → domain id for the exam bank (drives per-task derivations). */
export const taskDomains = ref<Record<string, string>>({})
export const speedLoading = ref<boolean>(true)
export const sweLoading = ref<boolean>(true)
// plan 065: autopilot qualification feed (side payload; null = not published). Loaded
// non-fatally — a missing licence feed must never take the score boards down.
export const qualificationFeed = ref<QualificationFeed | null>(null)
export const qualificationFeedError = ref<string | null>(null)
export const loading = computed<boolean>(() => speedLoading.value || sweLoading.value)
export const error = ref<string | null>(null)

import { pickSelectedExam, dedupeCellsAcrossExams, examFreeCellKey } from './examSelect'
export {
  orderedExamVersions,
  pickSelectedExam,
  isArchivedExam,
  type ExamPickCell,
} from './examSelect'

export function setSelectedExamFromQuery(value: unknown) {
  selectedExamQuery.value = typeof value === 'string' && value.trim() ? value : null
}

const examVersions = computed<ExamVersionInfo[]>(() => scorecardSweMeta.value?.exam_versions || [])

export const selectedExam = computed<string | null>(() => {
  return pickSelectedExam(
    selectedExamQuery.value,
    examVersions.value,
    scorecardSweMeta.value?.current_exam ?? null,
    scorecardSweCells.value,
  )
})

export const sweCellsByExam = computed<SweCell[]>(() => {
  const activeSweCells = scorecardSweCells.value
  if (!scorecardSweMeta.value?.version_aware) return activeSweCells
  const target = selectedExam.value
  if (!target) return activeSweCells
  return activeSweCells.filter((c) => c.canonical_version === target)
})

/** Speed projection: each cell once, from its newest exam (an older exam only when the
 * cell is absent from every newer one). Ranking keeps using sweCellsByExam. */
export const speedCells = computed<SweCell[]>(() =>
  dedupeCellsAcrossExams(
    scorecardSweCells.value,
    examVersions.value,
    (c) => c.canonical_version,
    examFreeCellKey,
  ),
)

export async function loadAllData() {
  speedLoading.value = true
  sweLoading.value = true
  error.value = null

  // Public model-dyno is PublicBundle-only: fleet-private compatibility
  // aggregates (./INDEX.json and ./COMP-INDEX.json) are retired from the public
  // deploy and never shipped, so do not fire guaranteed 404 requests for them.
  // Speed routes read directly from the PublicBundle snapshot projections below.
  try {
    const publicDashboard = await loadPublicBundleDashboardFeed()
    if (!publicDashboard.loaded) {
      throw new Error('PublicBundle dashboard snapshot missing; run python3 scripts/build-dashboard.py --no-build')
    }
    publicBundleFeedLoaded.value = true
    publicBundleRecords.value = publicDashboard.records
    publicBundleSweCells.value = publicDashboard.cells
    publicBundleSweMeta.value = publicDashboard.meta
    publicBundleSharedCells.value = publicDashboard.sharedCells
    publicBundleNorm.value = publicDashboard.norm
    publicBundleComp.value = publicDashboard.comp
    publicBundleDomainIndex.value = publicDashboard.domainIndex
    fleetMachines.value = publicDashboard.machines
    modelRegistry.value = publicDashboard.modelRegistry
    runConfigs.value = publicDashboard.runConfigs
    findings.value = publicDashboard.findings
    depthFindings.value = publicDashboard.depthFindings
    specDecodeFindings.value = publicDashboard.specDecodeFindings
    concurrencyRecords.value = publicDashboard.concurrencyRecords
    taskDomains.value = publicDashboard.taskDomains
    generatedAt.value = publicDashboard.generatedAt
    nowMs.value = generatedAt.value ? Date.parse(generatedAt.value) || Date.now() : Date.now()
    speedComp.value = publicDashboard.comp ?? null
    speedRecords.value = publicDashboard.records
    try {
      qualificationFeed.value = await loadQualificationFeed()
      qualificationFeedError.value = null
    } catch (qe: any) {
      qualificationFeed.value = null
      qualificationFeedError.value = qe?.message ?? String(qe)
    }
  } catch (e: any) {
    publicBundleFeedLoaded.value = false
    publicBundleRecords.value = []
    publicBundleSweCells.value = []
    publicBundleSweMeta.value = null
    publicBundleSharedCells.value = []
    publicBundleNorm.value = null
    publicBundleComp.value = null
    publicBundleDomainIndex.value = null
    speedRecords.value = []
    speedComp.value = null
    fleetMachines.value = []
    modelRegistry.value = []
    runConfigs.value = []
    findings.value = []
    depthFindings.value = []
    specDecodeFindings.value = []
    concurrencyRecords.value = []
    taskDomains.value = {}
    qualificationFeed.value = null
    generatedAt.value = null
    nowMs.value = Date.now()
    error.value = e.message
  } finally {
    speedLoading.value = false
    sweLoading.value = false
  }
}
