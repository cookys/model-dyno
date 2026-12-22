/**
 * Model index: one typed record per model, for the /next pages.
 *
 * Everything the pages show (best result, measures, ties, frontier, role standing) is
 * decided here, from the existing projection. A view formats; it never computes.
 *
 * Rules, in the order they are applied:
 *   1. A "setup" is one tested combination (weights, engine, effort, client, machine). The
 *      feed holds it once per exam version it was graded under; those are one setup.
 *   2. A setup may stand for its model only with a FULL run (`comparable`) that is not an
 *      experiment leg. The current exam goes first, then older versions of the same tasks.
 *   3. An exam that shares no tasks with the current one is never ranked with it.
 *   4. A missing value stays null. It is never 0 and never borrowed from another run; only
 *      the same run graded under another exam version may lend its speed (see `Reading.from`).
 */

import type { ExamVersionInfo, SweCell, SweMeta } from './store'
import type { FleetMachine, RegistryModel, RunConfig } from './publicBundle'
import type { QualificationEntry, QualificationFeed } from './qualificationFeed'
import { examFreeCellKey } from './examSelect.ts'
import { examSemver } from './examDisplay.ts'
import { cellAxesOf, isRankableCell, publisherOfRepo, registryModelForCell, wilsonLowOf } from './receipts.ts'
import { machineForCell, weightsFitBudget } from './advisor.ts'
import { machineVramGb } from './hardwareTiers.ts'
import { ROLES, buildQualificationMatrix, scoreText, type MatrixRole } from './qualificationMatrix.ts'

export { ROLES, type MatrixRole }

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type Place = 'local' | 'cloud'

export const MEASURES = ['pass', 'solved', 'toks', 'cost', 'tokens', 'weights', 'released'] as const
export type MeasureId = (typeof MEASURES)[number]

export interface MeasureSpec {
  better: 'high' | 'low'
  scale: 'linear' | 'log'
  /** The number belongs to the place it was measured in: local and cloud are not one kind. */
  placeBound: boolean
}

export const MEASURE_SPECS: Record<MeasureId, MeasureSpec> = {
  pass: { better: 'high', scale: 'linear', placeBound: false },
  solved: { better: 'high', scale: 'log', placeBound: true },
  toks: { better: 'high', scale: 'log', placeBound: true },
  cost: { better: 'low', scale: 'log', placeBound: false },
  tokens: { better: 'low', scale: 'log', placeBound: false },
  weights: { better: 'low', scale: 'log', placeBound: false },
  released: { better: 'high', scale: 'linear', placeBound: false },
}

/** One value, with what a reader needs to believe it. `value: null` = not recorded. */
export interface Reading {
  value: number | null
  /** Exam label the value was recorded under, when it is not the result's own version. */
  from: string | null
}

export type ExamRelation = 'current' | 'sameTasks' | 'other'

export interface ExamInfo {
  version: string
  label: string
  date: string | null
  tasks: number | null
  relation: ExamRelation
  /** How many of the current exam's tasks this version also has (from the graded tasks). */
  sharedTasks: number
  /** Position in the feed's version list; higher is newer. */
  order: number
  /**
   * Tasks whose check was changed after this version: a verdict on them under this version
   * says nothing about the current one. Read from runs graded under both: the newer grading
   * leaves these tasks out.
   */
  changedSince: Set<string>
}

/** One setup graded under one exam version. */
export interface ExamResult {
  exam: ExamInfo
  passed: number
  graded: number
  total: number
  rate: number
  lo: number
  hi: number
  /** The producer's own mark that this run covers enough tasks to be compared. */
  full: boolean
  /** Full, and not a leg of an experiment that varies the sampling. */
  rankable: boolean
  date: string | null
  solved: number | null
  toks: number | null
  cost: number | null
  tokens: number | null
  minutesPerTask: number | null
  runs: number | null
  range: [number, number] | null
  gate: string | null
  verdicts: Record<string, string>
  cell: SweCell
}

export interface Weights {
  gb: number | null
  repo: string | null
  publisher: string | null
  licence: string | null
  alias: string | null
}

export type MachineNote = 'gpuCountUnknown' | 'viaGateway' | null

export interface Setup {
  /** Short stable code: goes in links, never on screen. */
  code: string
  modelId: string
  place: Place
  quant: string | null
  engine: string | null
  draft: string | null
  thinking: string | null
  effort: string | null
  contextK: number | null
  kv: string | null
  temperature: string | null
  /** Local: the machine that ran the model. Cloud: null, the feed does not know it. */
  machine: string | null
  machineNote: MachineNote
  machineGb: number | null
  /** Cloud: the machine that ran the test client. Evidence only, it did not run the model. */
  clientMachine: string | null
  /** Cloud: who served the model. */
  servedBy: string | null
  client: string | null
  clientVersion: string | null
  clientOptions: string | null
  billing: string | null
  weights: Weights
  /** Newest exam version first. */
  results: ExamResult[]
  /** The result that may stand for this setup: full, current exam first. */
  best: ExamResult | null
  /** What to show when there is no full run. */
  shown: ExamResult
  /** Extra words that tell this setup apart from a sibling that otherwise looks the same. */
  apart: string[]
  /** Set when nothing on record differs from a sibling: it is the same setup run again. */
  repeat: { n: number; of: number } | null
  recipe: Recipe | null
}

export interface Recipe {
  config: string
  command: string
}

export type RoleState = 'passed' | 'failed' | 'untested'

export interface RoleSeat {
  runner: string
  effort: string | null
  state: Exclude<RoleState, 'untested'>
  date: string | null
  score: string
  evidenceUrl: string | null
  recordId: string | null
  legacy: boolean
  struck: boolean
  attempts: number
}

export interface RoleStanding {
  role: MatrixRole
  state: RoleState
  seats: RoleSeat[]
}

/** Why a model is, or is not, in the ranking. */
export type Standing = 'ranked' | 'otherExam' | 'experiment' | 'partial'

export interface ModelRecord {
  id: string
  name: string
  maker: string | null
  places: Place[]
  /** True when weights were run or a download source is on record; null = not recorded. */
  openWeights: true | null
  licence: string | null
  released: string | null
  lastTested: string | null
  setups: Setup[]
  roles: RoleStanding[]
  rolesPassed: number
  search: string
}

/**
 * Where to get the weights. A repository holds one checkpoint, so one that is only on record for
 * another setup comes with `own: false` and the page has to say which setup it is for.
 */
export function weightsSource(model: ModelRecord, setup: Setup): { repo: string; quant: string | null; own: boolean } | null {
  if (setup.weights.repo) return { repo: setup.weights.repo, quant: setup.quant, own: true }
  const other = model.setups.find((x) => x.weights.repo)
  return other?.weights.repo ? { repo: other.weights.repo, quant: other.quant, own: false } : null
}

export interface ModelIndex {
  models: ModelRecord[]
  byId: Map<string, ModelRecord>
  exams: ExamInfo[]
  current: ExamInfo | null
  taskDomains: Record<string, string>
  generatedAt: string | null
  /** Role-exam seats whose model has no coding result on this site. */
  seatsWithoutModel: string[]
}

export interface ModelIndexInput {
  cells: SweCell[]
  meta: SweMeta | null
  registry?: RegistryModel[]
  machines?: FleetMachine[]
  runConfigs?: RunConfig[]
  taskDomains?: Record<string, string>
  qualification?: Pick<QualificationFeed, 'defaults' | 'strikes'> | null
  generatedAt?: string | null
}

// ---------------------------------------------------------------------------
// Names: one model, one id, one spelling
// ---------------------------------------------------------------------------

const SAME_MODEL: Record<string, string> = {
  'qwen36-27b-nvfp4-unsloth': 'qwen3.6-27b',
  'beam-free': 'beam-1.0',
  'glimmer-1.5': 'muse-glimmer-1.5',
  'k3.1-pro': 'kimi-k3.1-pro',
  'code-k3': 'kimi-k3',
  'muse-spark-1.3-contributor': 'muse-spark-1.3',
}

/** Splits a feed name into the model and the reasoning effort some feeds bake into it. */
export function modelIdentity(raw: string): { id: string; effort: string | null } {
  let id = raw.trim().toLowerCase().replace(/^(opencode-go|kimi-code|openrouter)\//, '')
  id = id.replace(/^claude-/, '').replace(/^kimi-(code-k\d)/, '$1')
  let effort: string | null = null
  const tail = id.match(/^(.*\d.*)-(low|medium|high|xhigh)$/)
  if (tail) {
    id = tail[1]
    effort = tail[2]
  }
  id = id.replace(/^(opus|sonnet|haiku|fable)-(\d+)-(\d+)$/, '$1-$2.$3')
  return { id: SAME_MODEL[id] ?? id, effort }
}

const WORDS: Record<string, string> = {
  gpt: 'GPT', glm: 'GLM', oss: 'OSS', xs: 'XS', jc: 'JC', deepseek: 'DeepSeek', minimax: 'MiniMax',
  mimo: 'MiMo', longcat: 'LongCat', vibethinker: 'VibeThinker', thinkingcap: 'ThinkingCap', daisyrose: 'DaisyRose',
}
const CLAUDE = new Set(['opus', 'sonnet', 'haiku', 'fable'])
const FINETUNE_BASE: Record<string, string> = {
  'huihui-3.6-27b': 'Huihui Qwen3.6 27B',
  'huihui-3.8-27b': 'Huihui Qwen3.8 27B',
  'jc-3.8-27b': 'JC Qwen3.8 27B',
  'qwopus-3.6-27b': 'Qwopus3.6 27B',
  'gemma4-coder': 'Gemma 4 12B Coder',
}

/** Spells a model id the way its maker does. Formatting only: no word is added or lost. */
export function modelName(id: string): string {
  if (FINETUNE_BASE[id]) return FINETUNE_BASE[id]
  const parts = id.split('-').map((w) => {
    if (WORDS[w]) return WORDS[w]
    if (/^[vkmnah]\d/.test(w) || /^\d+(\.\d+)?b$/.test(w) || /^a\d+b$/.test(w)) return w.toUpperCase()
    return w.charAt(0).toUpperCase() + w.slice(1)
  })
  if (CLAUDE.has(id.split('-')[0])) parts.unshift('Claude')
  const text = parts.join(' ')
  return text.replace(/^(GPT|GLM) (?=[\dO])/, '$1-')
}

function shortCode(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0
  return h.toString(36).padStart(7, '0').slice(-5)
}

// ---------------------------------------------------------------------------
// Exams
// ---------------------------------------------------------------------------

function buildExams(cells: SweCell[], meta: SweMeta | null): ExamInfo[] {
  const versions: ExamVersionInfo[] = meta?.exam_versions ?? []
  const tasks = new Map<string, Set<string>>()
  for (const c of cells) {
    if (!c.canonical_version) continue
    const set = tasks.get(c.canonical_version) ?? new Set<string>()
    for (const t of Object.keys(c.task_verdicts ?? {})) set.add(t)
    tasks.set(c.canonical_version, set)
  }
  const currentId = meta?.current_exam ?? versions.find((v) => v.current)?.version ?? null
  const currentTasks = tasks.get(currentId ?? '') ?? new Set<string>()
  const known = new Map(versions.map((v, i) => [v.version, { v, i }]))
  const ids = new Set([...versions.map((v) => v.version), ...tasks.keys()])
  return [...ids].map((version): ExamInfo => {
    const row = known.get(version)
    const shared = [...(tasks.get(version) ?? [])].filter((t) => currentTasks.has(t)).length
    const relation: ExamRelation = version === currentId
      ? 'current'
      : currentTasks.size > 0 && shared >= currentTasks.size / 2 ? 'sameTasks' : 'other'
    return {
      version,
      label: examSemver(row?.v.label) ?? row?.v.label ?? version,
      date: row?.v.date ?? null,
      tasks: row?.v.n_tasks ?? null,
      relation,
      sharedTasks: shared,
      order: row?.i ?? -1,
      changedSince: new Set(),
    }
  })
}

function markChangedTasks(exams: ExamInfo[], setups: Setup[]) {
  const current = exams.find((e) => e.relation === 'current')
  if (!current) return
  const chain = exams.filter((e) => e.relation === 'sameTasks').sort((a, b) => b.order - a.order)
  let newer = new Set<string>()
  for (const exam of chain) {
    const dropped = new Set<string>()
    const kept = new Set<string>()
    for (const s of setups) {
      const old = s.results.find((r) => r.exam === exam && r.full)
      const now = s.results.find((r) => r.exam === current && r.full && r.cell.scored_at === old?.cell.scored_at)
      if (!old || !now) continue
      for (const t of Object.keys(old.verdicts)) (t in now.verdicts ? kept : dropped).add(t)
    }
    for (const t of dropped) if (!kept.has(t)) exam.changedSince.add(t)
    for (const t of newer) exam.changedSince.add(t)
    newer = exam.changedSince
  }
}

const RELATION_RANK: Record<ExamRelation, number> = { current: 2, sameTasks: 1, other: 0 }

/** > 0 when `a` should stand before `b`: exam first, then the safer pass rate. */
function strongerResult(a: ExamResult, b: ExamResult): number {
  return RELATION_RANK[a.exam.relation] - RELATION_RANK[b.exam.relation]
    || wilsonLowOf(a.cell) - wilsonLowOf(b.cell)
    || a.graded - b.graded
    || (a.date ?? '').localeCompare(b.date ?? '')
}

// ---------------------------------------------------------------------------
// Setups
// ---------------------------------------------------------------------------

const num = (v: number | null | undefined): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null

const text = (v: string | null | undefined): string | null => {
  const s = v?.trim()
  return !s || s === 'n/a' || s === '?' ? null : s
}

/**
 * 95% interval of a pass rate, from the counts shown next to it. The feed's own
 * `headline_ci` leaves out tasks that ended in an error while its pass rate counts them,
 * so on 80 results it does not fit the rate it stands beside.
 */
export function passInterval(passed: number, graded: number): { lo: number; hi: number } {
  return {
    lo: wilsonLowOf({ n_passed: passed, n_graded: graded }),
    hi: 1 - wilsonLowOf({ n_passed: graded - passed, n_graded: graded }),
  }
}

function resultOf(cell: SweCell, exam: ExamInfo): ExamResult | null {
  const passed = num(cell.n_passed)
  const graded = num(cell.n_graded)
  if (passed === null || graded === null || graded <= 0) return null
  const minutes = num(cell.med_wall)
  return {
    exam,
    passed,
    graded,
    total: num(cell.n_exam) ?? graded,
    rate: passed / graded,
    ...passInterval(passed, graded),
    full: cell.comparable === true,
    rankable: isRankableCell(cell),
    date: cell.scored_at?.slice(0, 10) ?? null,
    solved: num(cell.solved_per_hour),
    toks: num(cell.agentic_tok_s),
    cost: num(cell.usd_per_solved),
    tokens: num(cell.tok_per_solved),
    minutesPerTask: minutes === null ? null : minutes / 60,
    runs: num(cell.n_runs),
    range: cell.headline_range ?? null,
    gate: cell.gates?.verdict ?? null,
    verdicts: cell.task_verdicts ?? {},
    cell,
  }
}

/** A tuned or converted checkpoint is not its base: both names must carry the same marks. */
const LINEAGE_MARKS = /huihui|uncensored|abliterated|ablit|heretic|qwopus|thinkingcap|hauhau|aeon|apex|daisyrose|bonsai|cyber/g
const marksOf = (s: string) => [...new Set(s.toLowerCase().match(LINEAGE_MARKS) ?? [])]
  .map((m) => (m === 'ablit' ? 'abliterated' : m)).sort().join('+')
const plain = (s: string | null | undefined) => (s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')

function quantFromSlug(slug: string): string | null {
  const m = slug.match(/(?:UD-)?(?:IQ\d_[A-Z]+|Q\d_K_[A-Z]+|Q\d_K|Q8_0)(?=[-_.]|$)/)
  return m ? m[0] : null
}

/** The registry row, only when it is this checkpoint: same lineage marks and same quantization. */
function weightsRow(cell: SweCell, registry: RegistryModel[], quant: string | null): RegistryModel | null {
  const row = registryModelForCell(cell, registry)
  if (!row) return null
  if (marksOf(cell.cell ?? '') !== marksOf(`${row.alias} ${row.hf_repo ?? ''}`)) return null
  if (quant && row.quant && plain(quant) !== plain(row.quant)) return null
  return row
}

const ENGINES: Array<[RegExp, string]> = [
  [/^1cat-vllm/i, 'vLLM (1Cat fork)'],
  [/^vllm/i, 'vLLM'],
  [/^llama\.cpp/i, 'llama.cpp'],
  [/^lxe-volta/i, 'LXE Volta'],
  [/^sglang/i, 'SGLang'],
  [/^exl/i, 'ExLlamaV3'],
  [/^mlx/i, 'MLX'],
]
function engineName(raw: string | null): string | null {
  if (!raw) return null
  const known = ENGINES.find(([re]) => re.test(raw))
  if (known) return known[1]
  return (raw.charAt(0).toUpperCase() + raw.slice(1)).replace(/-(?=\d)/, ' ')
}

function parseMachine(raw: string | null): { name: string | null; note: MachineNote } {
  if (!raw) return { name: null, note: null }
  if (raw.includes('未記錄')) {
    if (raw.includes('經閘道')) return { name: null, note: 'viaGateway' }
    const name = raw.replace(/（[^）]*）/g, '').replace('未記錄', '').trim()
    return name ? { name: tidyMachine(name), note: 'gpuCountUnknown' } : { name: null, note: null }
  }
  return { name: tidyMachine(raw), note: null }
}

/** "RTX Pro 6000 Blackwell #1 + RTX Pro 6000 Blackwell #2" → "2×RTX PRO 6000 Blackwell". */
function tidyMachine(raw: string): string {
  const parts = raw.split(' + ').map((p) => p.replace(/ #\d+$/, ''))
  const joined = parts.length > 1 && parts.every((p) => p === parts[0]) ? `${parts.length}×${parts[0]}` : raw
  return joined
    .replace(/RTX Pro/g, 'RTX PRO')
    .replace(/\s*\((?:Ada|Volta|gfx\w+|sm_\d+|32-core)[^)]*\)/g, '')
    .replace(/Tesla |-SXM2/g, '')
    .replace(/(\d)×\s*/, '$1× ')
}

function parseClient(raw: string | null): Pick<Setup, 'client' | 'clientVersion' | 'clientOptions'> {
  if (!raw) return { client: null, clientVersion: null, clientOptions: null }
  const own = raw.match(/run-swe-(\w+)\.py@(\d+)(?:\+(.*))?$/)
  if (!own) return { client: raw, clientVersion: null, clientOptions: null }
  return { client: own[1] === 'openhands' ? 'OpenHands' : 'own', clientVersion: own[2], clientOptions: own[3] ?? null }
}

/**
 * A launch config belongs to a measurement only when the run was named after it: the run's
 * slug is `results-<config>[-local]-<served model>-<digest>`. A config that is merely for the
 * same model (another quantization, another drafter) is not offered.
 */
function recipeFor(cell: SweCell, runConfigs: RunConfig[]): Recipe | null {
  const slug = (cell.cell ?? '').replace(/^results-/, '').replace(/-[0-9a-f]{12}$/, '')
  for (const c of runConfigs) {
    if (!slug.startsWith(`${c.config}-`)) continue
    const rest = slug.slice(c.config.length + 1).replace(/^local-/, '')
    const model = plain(c.model?.replace(/\.gguf$/, ''))
    if (model && plain(rest).startsWith(model)) {
      return { config: c.config, command: `python scripts/launch.py ${c.config}` }
    }
  }
  return null
}

function buildSetup(
  key: string,
  modelId: string,
  effortFromName: string | null,
  results: ExamResult[],
  input: ModelIndexInput,
): Setup {
  results.sort((a, b) => b.exam.order - a.exam.order)
  const best = results.filter((r) => r.rankable)
    .reduce<ExamResult | null>((top, r) => (top && strongerResult(top, r) >= 0 ? top : r), null)
  const shown = best ?? results.reduce((top, r) => (
    (Number(top.full) - Number(r.full) || top.graded - r.graded || strongerResult(top, r)) >= 0 ? top : r))
  const cell = shown.cell
  const tags = cell.tags ?? {}
  const place: Place = cell.identity?.access === 'local' ? 'local' : 'cloud'
  const slug = cell.cell ?? ''

  const tagQuant = text(tags.quant)
  const quant = place === 'cloud' || tagQuant === 'service-native'
    ? null
    : tagQuant && tagQuant !== 'none' ? tagQuant : quantFromSlug(slug)
  const loose = registryModelForCell(cell, input.registry ?? [])
  const row = place === 'local' ? weightsRow(cell, input.registry ?? [], quant) : null
  const axes = cellAxesOf(cell, loose)
  const prov = cell.provenance ?? {}
  const repo = prov.weight_source ?? row?.hf_repo ?? null
  const rawMachine = text(cell.machine)
  const machine = parseMachine(rawMachine)
  const host = place === 'local' ? machineForCell(cell, input.machines ?? []) : null

  return {
    code: shortCode(key),
    modelId,
    place,
    quant: quant ?? row?.quant ?? null,
    engine: place === 'local' ? engineName(text(tags.engine) ?? axes.engine) : null,
    draft: axes.spec,
    thinking: axes.thinking,
    effort: text(tags.effort) ?? effortFromName,
    contextK: axes.ctxK,
    kv: text(tags.kv)?.toUpperCase() ?? null,
    temperature: axes.temp,
    machine: place === 'local' ? machine.name : null,
    machineNote: place === 'local' ? machine.note : null,
    machineGb: host ? machineVramGb(host) ?? host.vram_practical_gb : null,
    clientMachine: place === 'cloud' ? machine.name : null,
    servedBy: place === 'cloud' ? text(cell.operator) : null,
    ...parseClient(text(cell.harness)),
    billing: text(cell.billing),
    weights: {
      gb: row?.weights_gb ?? null,
      repo,
      publisher: publisherOfRepo(repo),
      licence: text(row?.license) === 'unknown' ? null : text(row?.license),
      alias: row?.alias ?? null,
    },
    results,
    best,
    shown,
    apart: [],
    repeat: null,
    recipe: place === 'local' ? recipeFor(cell, input.runConfigs ?? []) : null,
  }
}

/** The words a list prints for a setup. Two setups with the same words get `apart` added. */
export function setupSignature(s: Setup): string {
  return [s.place, s.quant, s.engine, s.draft, s.thinking, s.effort, s.machine, s.servedBy, s.client].join('|')
}

/** When the printed words are the same, name what the feed says is different. */
function tellApart(setups: Setup[]) {
  const groups = new Map<string, Setup[]>()
  for (const s of setups) groups.set(setupSignature(s), [...(groups.get(setupSignature(s)) ?? []), s])
  const extras: Array<(s: Setup) => string | null> = [
    (s) => (s.weights.publisher ? s.weights.publisher : null),
    (s) => (s.contextK ? `${s.contextK}K` : null),
    (s) => (s.kv ? `KV ${s.kv}` : null),
    (s) => (s.temperature ? `T=${s.temperature}` : null),
    (s) => text(s.shown.cell.tags?.draft_n) && `k=${s.shown.cell.tags?.draft_n}`,
    (s) => (s.clientVersion ? `v${s.clientVersion}` : null),
    (s) => s.clientOptions,
    (s) => text(s.shown.cell.tags?.lineage),
    (s) => text(s.shown.cell.tags?.variant),
    (s) => text(s.shown.cell.tags?.engine),
    (s) => s.shown.date,
  ]
  for (const group of groups.values()) {
    if (group.length < 2) continue
    for (const pick of extras) {
      const words = group.map((s) => [...s.apart].join('|'))
      if (new Set(words).size === group.length) break
      const values = group.map(pick)
      if (new Set(values).size < 2) continue
      group.forEach((s, i) => { if (values[i]) s.apart.push(values[i]!) })
    }
    const same = new Map<string, Setup[]>()
    for (const s of group) same.set(s.apart.join('|'), [...(same.get(s.apart.join('|')) ?? []), s])
    for (const runs of same.values()) {
      if (runs.length > 1) runs.forEach((s, i) => { s.repeat = { n: i + 1, of: runs.length } })
    }
  }
}

// ---------------------------------------------------------------------------
// Role exams
// ---------------------------------------------------------------------------

function seatModelId(engine: string, entry: QualificationEntry | null): string {
  const id = modelIdentity(engine).id
  if (/^(opus|sonnet|haiku)$/.test(id)) {
    const version = entry?.administration.model_version
    return version && version !== engine ? modelIdentity(version.replace(/-\d{8}$/, '')).id : id
  }
  return id
}

function buildRoles(input: ModelIndexInput): Map<string, Map<MatrixRole, RoleSeat[]>> {
  const out = new Map<string, Map<MatrixRole, RoleSeat[]>>()
  const feed = input.qualification
  if (!feed) return out
  for (const row of buildQualificationMatrix(feed.defaults, feed.strikes)) {
    for (const role of ROLES) {
      const cell = row.cells[role]
      if (!cell.entry || cell.state === 'untested') continue
      const id = seatModelId(row.engine, cell.entry)
      const roles = out.get(id) ?? new Map<MatrixRole, RoleSeat[]>()
      const seats = roles.get(role) ?? []
      seats.push({
        runner: row.runner,
        effort: row.effort ?? modelIdentity(row.engine).effort,
        state: cell.state === 'qualified' ? 'passed' : 'failed',
        date: cell.entry.administration.date?.slice(0, 10) ?? null,
        score: scoreText(cell.entry),
        evidenceUrl: cell.entry.feed.evidence_url,
        recordId: cell.entry.feed.record_id,
        legacy: cell.entry.feed.legacy,
        struck: row.struckRoles.includes(role),
        attempts: cell.attempts,
      })
      roles.set(role, seats)
      out.set(id, roles)
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// The index
// ---------------------------------------------------------------------------

export function buildModelIndex(input: ModelIndexInput): ModelIndex {
  const exams = buildExams(input.cells, input.meta)
  const examById = new Map(exams.map((e) => [e.version, e]))

  const models = new Map<string, Map<string, { effort: string | null; results: ExamResult[] }>>()
  for (const cell of input.cells) {
    const exam = examById.get(cell.canonical_version ?? '')
    const result = exam && resultOf(cell, exam)
    if (!result) continue
    const { id, effort } = modelIdentity(cell.identity?.canonical_model ?? cell.model)
    const setups = models.get(id) ?? new Map()
    const key = examFreeCellKey(cell)
    const setup = setups.get(key) ?? { effort, results: [] }
    setup.results.push(result)
    setups.set(key, setup)
    models.set(id, setups)
  }

  const roleSeats = buildRoles(input)
  const records = [...models].map(([id, raw]): ModelRecord => {
    const setups = [...raw].map(([key, s]) => buildSetup(key, id, s.effort, s.results, input))
    setups.sort((a, b) => Number(!!b.best) - Number(!!a.best) || strongerResult(b.shown, a.shown))
    tellApart(setups)
    const first = <T>(pick: (s: Setup) => T | null | undefined): T | null => {
      for (const s of setups) { const v = pick(s); if (v != null) return v }
      return null
    }
    const seats = roleSeats.get(id)
    const roles = ROLES.map((role): RoleStanding => {
      const list = [...(seats?.get(role) ?? [])]
        .sort((a, b) => Number(b.state === 'passed') - Number(a.state === 'passed') || (b.date ?? '').localeCompare(a.date ?? ''))
      return { role, seats: list, state: list[0]?.state ?? 'untested' }
    })
    const maker = first((s) => text(s.shown.cell.publisher))
    const name = modelName(id)
    const places = (['local', 'cloud'] as const).filter((p) => setups.some((s) => s.place === p))
    const words = setups.flatMap((s) => [s.quant, s.engine, s.machine, s.shown.cell.model, s.weights.publisher])
    return {
      id,
      name,
      maker,
      places,
      openWeights: places.includes('local') || first((s) => s.weights.repo) ? true : null,
      licence: first((s) => s.weights.licence),
      released: setups.flatMap((s) => s.results).map((r) => r.cell.model_released).find(Boolean) ?? null,
      lastTested: setups.map((s) => s.shown.date).reduce((a, b) => ((b ?? '') > (a ?? '') ? b : a), null),
      setups,
      roles,
      rolesPassed: roles.filter((r) => r.state === 'passed').length,
      search: [...new Set([id, name, maker, ...words].filter(Boolean))].join(' ').toLowerCase(),
    }
  })
  markChangedTasks(exams, records.flatMap((m) => m.setups))
  records.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }))

  return {
    models: records,
    byId: new Map(records.map((m) => [m.id, m])),
    exams: exams.sort((a, b) => b.order - a.order),
    current: exams.find((e) => e.relation === 'current') ?? null,
    taskDomains: input.taskDomains ?? {},
    generatedAt: input.generatedAt ?? null,
    seatsWithoutModel: [...roleSeats.keys()].filter((id) => !models.has(id)).sort(),
  }
}

// ---------------------------------------------------------------------------
// Rows: a model seen through the current filters
// ---------------------------------------------------------------------------

export interface ModelFilter {
  place: Place | null
  /** Memory in GB the weights must fit in, with room left for the context. */
  fitGb: number | null
  open: boolean
  /** Percent. */
  minPass: number | null
  roles: MatrixRole[]
  releasedSince: string | null
  testedSince: string | null
  q: string
}

export const NO_FILTER: ModelFilter = {
  place: null, fitGb: null, open: false, minPass: null, roles: [], releasedSince: null, testedSince: null, q: '',
}

export interface ModelRow {
  model: ModelRecord
  setup: Setup
  result: ExamResult
  standing: Standing
  readings: Record<MeasureId, Reading>
  /** How many full setups the shown one was picked from: the best of 40 is luckier than the best of 1. */
  pickedFrom: number
}

const NONE: Reading = { value: null, from: null }

/**
 * Reads one measure of a result. Speed, cost and tokens describe the run, so when the newer
 * grading left them out, the same run (same setup, same scoring date) graded under another
 * version supplies them and is named in `from`.
 */
function readRun(setup: Setup, result: ExamResult, pick: (r: ExamResult) => number | null): Reading {
  const own = pick(result)
  if (own !== null) return { value: own, from: null }
  const twin = setup.results.find((r) => r !== result && r.date !== null
    && r.cell.scored_at === result.cell.scored_at && pick(r) !== null)
  return twin ? { value: pick(twin), from: twin.exam.label } : NONE
}

export function releasedAsNumber(date: string | null): number | null {
  if (!date) return null
  const [y, m, d] = date.split('-').map(Number)
  return Date.UTC(y, m - 1, d || 1)
}

export function readingsOf(model: ModelRecord, setup: Setup, result: ExamResult): Record<MeasureId, Reading> {
  return {
    pass: { value: result.rate, from: null },
    solved: readRun(setup, result, (r) => r.solved),
    toks: readRun(setup, result, (r) => r.toks),
    cost: readRun(setup, result, (r) => r.cost),
    tokens: readRun(setup, result, (r) => r.tokens),
    weights: { value: setup.weights.gb, from: null },
    released: { value: releasedAsNumber(model.released), from: null },
  }
}

function standingOf(setup: Setup): Standing {
  if (setup.best) return setup.best.exam.relation === 'other' ? 'otherExam' : 'ranked'
  return setup.shown.full ? 'experiment' : 'partial'
}

export function rowOf(model: ModelRecord, setup: Setup, pickedFrom = 1): ModelRow {
  const result = setup.best ?? setup.shown
  return { model, setup, result, standing: standingOf(setup), readings: readingsOf(model, setup, result), pickedFrom }
}

const STANDING_RANK: Record<Standing, number> = { ranked: 3, otherExam: 2, experiment: 1, partial: 0 }

/** The one setup that stands for a model among `setups`, or null when none is left. */
export function representativeRow(model: ModelRecord, setups: Setup[] = model.setups): ModelRow | null {
  let top: Setup | null = null
  for (const s of setups) {
    if (!top) { top = s; continue }
    const step = STANDING_RANK[standingOf(s)] - STANDING_RANK[standingOf(top)]
      || (standingOf(s) === 'partial' ? s.shown.graded - top.shown.graded : 0)
      || strongerResult(s.best ?? s.shown, top.best ?? top.shown)
    if (step > 0) top = s
  }
  if (!top) return null
  const standing = standingOf(top)
  return rowOf(model, top, setups.filter((s) => standingOf(s) === standing).length)
}

/** Fits when the recorded weights leave room for the context, or when it ran on a machine that small. */
export function setupFits(s: Setup, gb: number): boolean {
  if (s.place !== 'local') return false
  return weightsFitBudget(s.weights.gb, gb) || (s.machineGb !== null && s.machineGb <= gb)
}

/** Filters that pick among a model's setups; the others judge the model itself. */
function setupPasses(s: Setup, f: ModelFilter): boolean {
  if (f.place && s.place !== f.place) return false
  if (f.fitGb !== null && !setupFits(s, f.fitGb)) return false
  if (f.testedSince && !((s.shown.date ?? '') >= f.testedSince)) return false
  return true
}

/**
 * One row per model that passes. A filter on hardware, place or date narrows the setups
 * first, so "fits in 32 GB" shows the best result that does fit, not the model's overall best.
 */
export function selectRows(index: ModelIndex, f: ModelFilter): ModelRow[] {
  const words = f.q.toLowerCase().split(/\s+/).filter(Boolean)
  const rows: ModelRow[] = []
  for (const m of index.models) {
    if (f.open && !m.openWeights) continue
    if (f.roles.some((role) => m.roles.find((r) => r.role === role)?.state !== 'passed')) continue
    if (f.releasedSince && !((m.released ?? '') >= f.releasedSince)) continue
    if (!words.every((w) => m.search.includes(w))) continue
    const row = representativeRow(m, m.setups.filter((s) => setupPasses(s, f)))
    if (!row) continue
    if (f.minPass !== null && !(row.standing === 'ranked' && row.result.rate * 100 >= f.minPass)) continue
    rows.push(row)
  }
  return rows
}

// ---------------------------------------------------------------------------
// Sorting: ranked rows first, missing values last, in either direction
// ---------------------------------------------------------------------------

export type SortKey = MeasureId | 'name' | 'roles' | 'tested'
export interface Sort { key: SortKey; dir: 'asc' | 'desc' }

export function defaultDir(key: SortKey): Sort['dir'] {
  if (key === 'name') return 'asc'
  if (key === 'roles' || key === 'tested') return 'desc'
  return MEASURE_SPECS[key].better === 'high' ? 'desc' : 'asc'
}

function sortValue(row: ModelRow, key: SortKey): number | string | null {
  if (key === 'name') return row.model.name
  if (key === 'tested') return row.result.date
  // Two solved of three is not a better result than 22 of 33: runs of different length sort by the safe end.
  if (key === 'pass' && row.standing !== 'ranked') return row.result.lo
  if (key === 'roles') return row.model.roles.some((r) => r.state !== 'untested') ? row.model.rolesPassed : null
  return row.readings[key].value
}

export function sortRows(rows: ModelRow[], sort: Sort): ModelRow[] {
  const sign = sort.dir === 'asc' ? 1 : -1
  return [...rows].sort((a, b) => {
    const ranked = Number(b.standing === 'ranked') - Number(a.standing === 'ranked')
    if (ranked) return ranked
    const va = sortValue(a, sort.key)
    const vb = sortValue(b, sort.key)
    if (va === null || vb === null) {
      if (va !== vb) return va === null ? 1 : -1
    } else if (va !== vb) {
      const step = typeof va === 'string'
        ? va.localeCompare(vb as string, 'en', { numeric: true })
        : va - (vb as number)
      return step * sign
    }
    return b.result.lo - a.result.lo || a.model.name.localeCompare(b.model.name, 'en', { numeric: true })
  })
}

// ---------------------------------------------------------------------------
// Ties
// ---------------------------------------------------------------------------

/**
 * Speed, cost and token counts come from one run each, so the feed holds no interval for
 * them. Two values closer than this share are called equal.
 */
export const EVEN_WITHIN = 0.1

export const overlaps = (a: { lo: number; hi: number }, b: { lo: number; hi: number }): boolean =>
  a.lo <= b.hi && b.lo <= a.hi

/** Ids of the best values: more than one id means they tie. Missing values never win. */
export function bestOf(
  items: Array<{ id: string; value: number | null; lo?: number; hi?: number }>,
  better: 'high' | 'low',
  evenWithin = EVEN_WITHIN,
): string[] {
  const have = items.filter((i): i is typeof i & { value: number } => i.value !== null)
  if (have.length < 2) return []
  const top = have.reduce((a, b) => ((better === 'high' ? b.value > a.value : b.value < a.value) ? b : a))
  return have.filter((i) => {
    if (i === top) return true
    if (i.lo !== undefined && i.hi !== undefined && top.lo !== undefined && top.hi !== undefined) {
      return overlaps({ lo: i.lo, hi: i.hi }, { lo: top.lo, hi: top.hi })
    }
    return Math.abs(i.value - top.value) <= evenWithin * Math.max(Math.abs(top.value), Math.abs(i.value))
  }).map((i) => i.id)
}

/** The strongest ranked row and every row its interval cannot separate from it. */
export function leadersByPass(rows: ModelRow[]): { top: ModelRow; tied: ModelRow[] } | null {
  const ranked = rows.filter((r) => r.standing === 'ranked')
  if (!ranked.length) return null
  const top = ranked.reduce((a, b) => (b.result.rate > a.result.rate
    || (b.result.rate === a.result.rate && b.result.lo > a.result.lo) ? b : a))
  return { top, tied: ranked.filter((r) => r !== top && overlaps(r.result, top.result)) }
}

// ---------------------------------------------------------------------------
// The trade-off chart
// ---------------------------------------------------------------------------

export interface PlotPoint { row: ModelRow; x: number; y: number; frontier: boolean }
export interface Plot {
  points: PlotPoint[]
  /** One line per kind of number: local and cloud speeds are never joined in one line. */
  frontiers: Array<{ place: Place | null; points: PlotPoint[] }>
  notPlotted: Array<{ row: ModelRow; missing: MeasureId[]; }>
}

export function paretoFront<T extends { x: number; y: number }>(points: T[], xBetter: 'high' | 'low', yBetter: 'high' | 'low'): T[] {
  const sx = xBetter === 'high' ? -1 : 1
  const sy = yBetter === 'high' ? -1 : 1
  const front: T[] = []
  let bestY = Infinity
  for (const p of [...points].sort((a, b) => sx * (a.x - b.x) || sy * (a.y - b.y))) {
    if (sy * p.y < bestY) {
      front.push(p)
      bestY = sy * p.y
    }
  }
  return front
}

export function buildPlot(rows: ModelRow[], x: MeasureId, y: MeasureId): Plot {
  const points: PlotPoint[] = []
  const notPlotted: Plot['notPlotted'] = []
  for (const row of rows) {
    const vx = row.readings[x].value
    const vy = row.readings[y].value
    const missing = [...new Set([x, y])].filter((m) => row.readings[m].value === null)
    if (row.standing !== 'ranked' || vx === null || vy === null) notPlotted.push({ row, missing })
    else points.push({ row, x: vx, y: vy, frontier: false })
  }
  const split = MEASURE_SPECS[x].placeBound || MEASURE_SPECS[y].placeBound
  const groups: Array<{ place: Place | null; list: PlotPoint[] }> = split
    ? (['cloud', 'local'] as const).map((place) => ({ place, list: points.filter((p) => p.row.setup.place === place) }))
    : [{ place: null, list: points }]
  const frontiers = groups.filter((g) => g.list.length > 0).map((g) => {
    const front = x === y ? [] : paretoFront(g.list, MEASURE_SPECS[x].better, MEASURE_SPECS[y].better)
    front.forEach((p) => { p.frontier = true })
    return { place: g.place, points: front }
  })
  return { points, frontiers, notPlotted }
}

// ---------------------------------------------------------------------------
// Where one model stands in the field (model page)
// ---------------------------------------------------------------------------

export interface FieldPosition {
  measure: MeasureId
  value: number
  /** 1 = best. */
  rank: number
  of: number
  tiedWithBest: boolean
  /** Every ranked model's value, for the strip. */
  field: number[]
  place: Place | null
}

/** Position among ranked models; a speed is only placed among models run in the same kind of place. */
export function fieldPosition(index: ModelIndex, row: ModelRow, measure: MeasureId): FieldPosition | null {
  const value = row.readings[measure].value
  if (value === null || row.standing !== 'ranked') return null
  const { better, placeBound } = MEASURE_SPECS[measure]
  const place = placeBound ? row.setup.place : null
  const others = index.models.filter((m) => m !== row.model)
    .map((m) => representativeRow(m, place ? m.setups.filter((s) => s.place === place) : m.setups))
    .filter((r): r is ModelRow => r?.standing === 'ranked' && r.readings[measure].value !== null)
  const rows = [row, ...others]
  const better_ = (v: number) => (better === 'high' ? v > value : v < value)
  const field = rows.map((r) => r.readings[measure].value!)
  const best = bestOf(rows.map((r) => ({
    id: r.model.id,
    value: r.readings[measure].value,
    ...(measure === 'pass' ? { lo: r.result.lo, hi: r.result.hi } : {}),
  })), better)
  return { measure, value, rank: field.filter(better_).length + 1, of: field.length, tiedWithBest: best.length > 1 && best.includes(row.model.id), field, place }
}
