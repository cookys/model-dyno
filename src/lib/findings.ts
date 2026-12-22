/** What the experiments say: the same model with one thing changed. Views format, this decides. */

import type { SweCell } from './store'
import type { RegistryModel, SpecDecodeFinding } from './publicBundle'
import { overlaps, passInterval, tidyMachine, type ExamInfo, type ExamResult, type ModelIndex, type Setup } from './modelIndex.ts'
import { sharedTaskIds } from './modelCompare.ts'
import { modelIdentity, modelName } from './names.ts'
import { matchedPairsForModel, type PairAxis } from './matchedPairs.ts'
import { variantReceiptsForModel } from './receipts.ts'

// ---------------------------------------------------------------------------
// The best run of each version of a model's weights
// ---------------------------------------------------------------------------

export interface WeightsRow {
  /** The quantization, or the model name when the weights themselves were changed. */
  label: string
  modelId: string
  result: ExamResult
  /** Runs this one was picked from. */
  runs: number
  /** Solved, of the tasks every row of the group was graded on. */
  solved: number
  /** Size of the weights, when any run of this version has it on record. */
  gb: number | null
  lo: number
  hi: number
}
export interface WeightsGroup {
  id: string
  name: string
  /** Tasks every row was graded on. */
  tasks: number
  rows: WeightsRow[]
  /** Below the best by more than the noise. The others tie with it. */
  behind: string[]
}

/** A run this short of the whole exam says too little to stand beside the others. */
const ENOUGH_TASKS = 30

/** The best run, graded on nearly every task of this exam. Runs made to test one setting do not count. */
function bestRun(setups: Setup[]): { result: ExamResult; runs: number } | null {
  const better = (a: ExamResult, b: ExamResult) => (b.lo > a.lo ? b : a)
  const runs = setups.flatMap((s) => {
    const list = s.results.filter((r) => r.exam.relation !== 'other' && r.graded >= ENOUGH_TASKS && !(r.full && !r.rankable))
    return list.length ? [list.reduce(better)] : []
  })
  return runs.length ? { result: runs.reduce(better), runs: runs.length } : null
}

function group(id: string, name: string, entries: Array<{ label: string; modelId: string; setups: Setup[] }>): WeightsGroup | null {
  const found = entries.flatMap((e) => {
    const best = bestRun(e.setups)
    return best ? [{ label: e.label, modelId: e.modelId, gb: e.setups.find((s) => s.weights.gb)?.weights.gb ?? null, ...best }] : []
  })
  if (found.length < 2) return null
  const tasks = sharedTaskIds(found.map((r) => r.result))
  if (tasks.length < ENOUGH_TASKS - 5) return null
  const rows = found.map((r): WeightsRow => {
    const solved = tasks.filter((t) => r.result.verdicts[t] === 'PASS').length
    return { ...r, solved, ...passInterval(solved, tasks.length) }
  }).sort((a, b) => b.solved - a.solved || b.runs - a.runs)
  return { id, name, tasks: tasks.length, rows, behind: rows.filter((r) => !overlaps(r, rows[0])).map((r) => r.label) }
}

const runsOf = (g: WeightsGroup) => g.rows.reduce((n, r) => n + r.runs, 0)

/** Models tested in two or more quantizations, the most tested first. */
export function quantGroups(index: ModelIndex): WeightsGroup[] {
  return index.models.flatMap((m) => {
    const quants = [...new Set(m.setups.map((s) => s.quant))].filter((q): q is string => q !== null)
    return group(m.id, m.name, quants.map((q) => ({ label: q, modelId: m.id, setups: m.setups.filter((s) => s.quant === q) }))) ?? []
  }).sort((a, b) => runsOf(b) - runsOf(a))
}

/** Models made from another model's weights, next to the original. */
export function modifiedGroups(index: ModelIndex): WeightsGroup[] {
  return index.models.flatMap((base) => {
    const family = [base, ...index.models.filter((m) => m.base === base.id)]
    const g = group(base.id, base.name, family.map((m) => ({ label: m.name, modelId: m.id, setups: m.setups.filter((s) => s.place === 'local') })))
    return g?.rows.some((r) => r.modelId === base.id) ? [g] : []
  })
}

// ---------------------------------------------------------------------------
// Controlled pairs: two runs that agree on everything but one setting
// ---------------------------------------------------------------------------

export interface PairSide { value: string; passed: number; graded: number; lo: number; hi: number }
export interface ControlledPair {
  axis: Exclude<PairAxis, 'engine'>
  id: string
  name: string
  exam: ExamInfo
  a: PairSide
  b: PairSide
  tied: boolean
  /** How many times as fast `a` was, in real tok/s; null when one of them has no speed. */
  speed: number | null
}

const AXES: PairAxis[] = ['quant', 'publisher', 'drafter', 'effort', 'thinking', 'temp', 'machine', 'ctx', 'tp', 'variant']

/**
 * Pairs of different engine builds are only counted: their names say nothing to a reader who
 * does not have those builds.
 */
export function controlledPairs(index: ModelIndex, cells: SweCell[], registry: RegistryModel[]): { pairs: ControlledPair[]; engineBuilds: number } {
  const pairs = new Map<string, ControlledPair>()
  const builds = new Set<string>()
  const newestFirst = [...index.exams].sort((a, b) => Number(b.relation === 'current') - Number(a.relation === 'current') || b.order - a.order)
  for (const exam of newestFirst) {
    const graded = cells.filter((c) => c.canonical_version === exam.version)
    for (const raw of new Set(graded.map((c) => c.identity?.canonical_model ?? c.model))) {
      const { id } = modelIdentity(raw)
      for (const p of matchedPairsForModel(variantReceiptsForModel(raw, graded, registry))) {
        const key = [id, p.axis, ...[p.aValue, p.bValue].sort()].join('|')
        if (p.axis === 'engine') { builds.add(key); continue }
        if (pairs.has(key)) continue
        const side = (r: typeof p.a, value: string): PairSide => ({
          value: p.axis === 'machine' ? tidyMachine(r.cell.machine ?? value) : value,
          passed: r.cell.n_passed ?? 0,
          graded: r.cell.n_graded ?? 0,
          ...passInterval(r.cell.n_passed ?? 0, r.cell.n_graded ?? 1),
        })
        pairs.set(key, { axis: p.axis, id, name: modelName(id), exam, a: side(p.a, p.aValue), b: side(p.b, p.bValue), tied: p.withinNoise, speed: p.speedRatio })
      }
    }
  }
  return {
    pairs: [...pairs.values()].sort((a, b) => AXES.indexOf(a.axis) - AXES.indexOf(b.axis) || a.name.localeCompare(b.name, 'en', { numeric: true })),
    engineBuilds: builds.size,
  }
}

// ---------------------------------------------------------------------------
// Speculative decoding
// ---------------------------------------------------------------------------

export interface SpecRow {
  target: string
  method: string
  machine: string | null
  workload: string | null
  note: string | null
  speedup: number
}

const METHODS: Record<string, string> = { dflash: 'DFlash', dflash2: 'DFlash2', dspark: 'DSpark', mtp: 'MTP' }

/** Whole tasks first: a faster token stream is only worth something when the work gets done sooner. */
export function specRows(list: SpecDecodeFinding[]): { tasks: SpecRow[]; tokens: SpecRow[] } {
  const rows = (tasks: boolean) => list
    .filter((f) => f.speedup !== null && (f.metric === 'agentic') === tasks)
    .map((f): SpecRow => ({
      target: f.target ?? '',
      method: METHODS[f.method ?? ''] ?? f.method ?? '',
      machine: f.machine ? tidyMachine(f.machine) : null,
      workload: f.workload,
      note: f.note,
      speedup: f.speedup!,
    }))
    .sort((a, b) => b.speedup - a.speedup)
  return { tasks: rows(true), tokens: rows(false) }
}

/** Place on a log axis from `min` to `1/min`, with "no change" in the middle. 0 to 1. */
export const ratioAt = (x: number, min: number): number =>
  Math.max(0, Math.min(1, (Math.log(x) - Math.log(min)) / (-2 * Math.log(min))))
