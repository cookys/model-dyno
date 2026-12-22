/** Speeds, grouped by the machine they belong to: during the exam, and in plain tests without a task. */

import type { ConcurrencyRecord, FleetMachine } from './publicBundle'
import type { SpeedRecord } from './store'
import { machineVramGb } from './machines.ts'
import { engineName, findModel, representativeRow, rowOf, sortRows, tidyMachine, type ModelIndex, type ModelRow, type Place, type Setup } from './modelIndex.ts'
import { modelName } from './names.ts'

export interface MachineTests<T> {
  key: string
  name: string
  /** Linux or Windows, when the records say it: the same machine gives other speeds. */
  os: string | null
  memoryGb: number | null
  /** One memory for the processor and the graphics part. */
  shared: boolean
  rows: T[]
}

interface Named {
  model: string
  /** Set when the model has a page here. */
  modelId: string | null
}
/** Long prompts, one or more requests at once on one server. */
export interface LoadRow extends Named {
  engine: string | null
  contextK: number | null
  streams: number
  total: number
  perStream: number | null
  firstTokenS: number | null
  date: string | null
}
/** A short prompt and a short answer, one request. */
export interface ShortRow extends Named {
  quant: string | null
  engine: string | null
  draft: string | null
  prompt: number | null
  output: number
  date: string | null
}

const OS: Record<string, string> = { linux: 'Linux', cachyos: 'Linux', windows: 'Windows' }

function byMachine<R, T>(records: R[], label: (r: R) => string | null | undefined, machines: FleetMachine[], rows: (list: R[]) => T[]): Array<MachineTests<T>> {
  const groups = new Map<string, { raw: string; os: string | null; list: R[] }>()
  for (const r of records) {
    const raw = label(r)
    if (!raw) continue
    const os = OS[raw.match(/ -(\w+)$/)?.[1] ?? ''] ?? null
    const key = [tidyMachine(raw), os].filter(Boolean).join(', ')
    const g = groups.get(key) ?? { raw, os, list: [] }
    g.list.push(r)
    groups.set(key, g)
  }
  return [...groups].map(([key, { raw, os, list }]) => {
    const fleet = machines.find((m) => m.aliases.includes(raw))
    return { key, name: tidyMachine(raw), os, memoryGb: fleet ? machineVramGb(fleet) : null, shared: fleet?.memory_kind === 'unified', rows: rows(list) }
  }).filter((g) => g.rows.length > 0).sort((a, b) => b.rows.length - a.rows.length || a.key.localeCompare(b.key, 'en', { numeric: true }))
}

const QUANT = /(?:UD-)?I?Q\d\w*|NVFP4|MXFP4|FP8|INT4|bf16|\d-?bit/i
const TAIL = /[-_:](?:mlx|dflash|mtp|ud|gguf|fp8|int4|bf16|\d-?bit|i?q\d\w*)$/i

/** These records name the file. The model page uses one name per model, so this does too. */
function nameOf(index: ModelIndex, raw: string): Named {
  const model = findModel(index, raw)
  if (model) return { model: model.name, modelId: model.id }
  let name = raw.toLowerCase()
  while (TAIL.test(name)) name = name.replace(TAIL, '')
  return { model: modelName(name.replace(/:/g, '-')), modelId: null }
}

function draftOf(text: string): string | null {
  if (/no[- ]?(mtp|spec)/i.test(text)) return null
  const m = /dflash2|dflash|dspark|mtp/i.exec(text)?.[0].toLowerCase()
  return m ? ({ dflash2: 'DFlash2', dflash: 'DFlash', dspark: 'DSpark', mtp: 'MTP' } as Record<string, string>)[m] : null
}

/** Context lengths of about the same size are one row; the length printed is the one that was run. */
const CONTEXT_STEPS = [40e3, 160e3]
const contextStep = (n: number | null) => (n === null ? -1 : CONTEXT_STEPS.filter((step) => n > step).length)

/** Per model and context length, the run with the highest total. */
export function loadTests(records: ConcurrencyRecord[], index: ModelIndex, machines: FleetMachine[]): Array<MachineTests<LoadRow>> {
  return byMachine(records, (r) => r.machine, machines, (list) => {
    const best = new Map<string, LoadRow>()
    for (const r of list) {
      if (!r.model || !r.concurrency || !r.total_tok_s) continue
      // One stream cannot be faster than all of them together: such a record has a wrong total.
      if (r.per_stream_tok_s !== null && r.per_stream_tok_s > r.total_tok_s * 1.05) continue
      const named = nameOf(index, r.model)
      const key = `${named.model}|${contextStep(r.ctx)}`
      if (r.total_tok_s <= (best.get(key)?.total ?? 0)) continue
      best.set(key, {
        ...named,
        engine: engineName(r.engine),
        contextK: r.ctx === null ? null : r.ctx / 1000,
        streams: r.concurrency,
        total: r.total_tok_s,
        perStream: r.per_stream_tok_s,
        firstTokenS: r.ttft_ms === null ? null : r.ttft_ms / 1000,
        date: r.date?.slice(0, 10) ?? null,
      })
    }
    return [...best.values()].sort((a, b) => a.model.localeCompare(b.model, 'en', { numeric: true }) || (a.contextK ?? 0) - (b.contextK ?? 0))
  })
}

/** Per model, quantization and drafter, the run that wrote fastest. */
export function shortTests(records: SpeedRecord[], index: ModelIndex, machines: FleetMachine[]): Array<MachineTests<ShortRow>> {
  return byMachine(records, (r) => r.profile, machines, (list) => {
    const best = new Map<string, ShortRow>()
    for (const r of list) {
      if (!r.model_alias || !r.tg128_tps) continue
      const named = nameOf(index, r.model_alias)
      const quant = QUANT.exec(r.quant ?? '')?.[0].replace(/(\d)bit/, '$1-bit') ?? null
      const draft = draftOf(`${r.quant} ${r.model_alias} ${r.engine}`)
      const key = [named.model, quant?.toLowerCase(), draft].join('|')
      if (r.tg128_tps <= (best.get(key)?.output ?? 0)) continue
      best.set(key, {
        ...named,
        quant,
        engine: engineName(r.engine ?? null),
        draft,
        prompt: r.pp512_tps || null,
        output: r.tg128_tps,
        date: r.timestamp?.slice(0, 10) ?? null,
      })
    }
    return [...best.values()].sort((a, b) => b.output - a.output)
  })
}

export interface ExamMachine {
  key: string
  /** One setup of the group, for the words about the machine. */
  setup: Setup
  /** Models whose machine was worked out afterwards from other records. */
  workedOut: string[]
  rows: ModelRow[]
}

/** Exactly known machines come first, then those with an open number of GPUs, then no machine at all. */
const doubt = (s: Setup) => (s.machine === null ? 2 : s.machineNote ? 1 : 0)
const fullRuns = (m: ExamMachine) => m.rows.filter((r) => r.standing === 'ranked').length
const hasSpeed = ({ readings }: ModelRow) => readings.solved.value !== null || readings.toks.value !== null

/**
 * What the models reached while they solved the exam tasks. One row for each model on a machine:
 * its best exam result there, as in the model list. The machine is the one that served the model.
 * Cloud results are one group, since the service's machine is not known.
 */
export function examSpeeds(index: ModelIndex, place: Place): ExamMachine[] {
  const groups = new Map<string, Map<string, Setup[]>>()
  for (const model of index.models) {
    for (const setup of model.setups) {
      if (setup.place !== place || !hasSpeed(rowOf(model, setup))) continue
      const key = place === 'cloud' ? 'cloud' : [setup.machine, setup.machineNote].join('|')
      const group = groups.get(key) ?? new Map<string, Setup[]>()
      group.set(model.id, [...(group.get(model.id) ?? []), setup])
      groups.set(key, group)
    }
  }
  return [...groups].map(([key, group]) => {
    const rows = sortRows([...group].map(([id, setups]) => representativeRow(index.byId.get(id)!, setups)!), { key: 'solved', dir: 'desc' })
    return {
      key,
      setup: rows[0].setup,
      workedOut: rows.filter((r) => r.setup.machineBackfilled).map((r) => r.model.name),
      rows,
    }
  }).sort((a, b) => doubt(a.setup) - doubt(b.setup) || fullRuns(b) - fullRuns(a)
    || b.rows.length - a.rows.length || a.key.localeCompare(b.key, 'en', { numeric: true }))
}

/** Models that took the exam at this place without any recorded speed. */
export const withoutExamSpeed = (index: ModelIndex, place: Place): string[] =>
  index.models.filter((m) => m.places.includes(place) && !m.setups.some((s) => s.place === place && hasSpeed(rowOf(m, s))))
    .map((m) => m.name)
