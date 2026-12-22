/**
 * Side-by-side comparison of two to five results, built from the model index.
 *
 * Two results from different exam versions are compared on the tasks both were graded on
 * and whose check did not change in between. The page's sentences come from `facts`, so the
 * words and the table can never disagree.
 */

import {
  MEASURE_SPECS, ROLES, bestOf, overlaps, passInterval as interval,
  type ExamInfo, type ExamResult, type ModelRow, type MeasureId, type Reading, type RoleState,
} from './modelIndex.ts'

export const GROUPS = ['quality', 'speed', 'cost', 'roles', 'kinds', 'setup', 'dates'] as const
export type GroupId = (typeof GROUPS)[number]

export type Mark = 'best' | 'tie' | null

export interface CompareCell {
  /** Numeric value, or null when not recorded. */
  value: number | null
  /** Text value for setup and date rows, or null when not recorded. */
  text: string | null
  reading?: Reading
  count?: { solved: number; of: number }
  role?: RoleState
  mark: Mark
}

export interface CompareRow {
  id: string
  group: GroupId
  cells: CompareCell[]
  /** False when every value is the same, or no difference is larger than the noise. */
  differs: boolean
  /** True when no column has a value. */
  empty: boolean
}

export type Warning =
  | { type: 'examVersions'; labels: string[]; shared: number }
  | { type: 'noSharedTasks'; columns: number[] }
  | { type: 'partial'; columns: number[] }
  | { type: 'clients'; clients: string[] }
  | { type: 'places' }
  | { type: 'luck'; column: number; of: number }
  | { type: 'unchecked'; columns: number[] }

export type Fact =
  | { type: 'solved'; order: number[]; solved: number[]; total: number; /** Columns the top one really beats. */ behind: number[] }
  | { type: 'ratio'; measure: 'solved' | 'cost'; best: number[]; value: number; others: Array<{ column: number; times: number }>; missing: number[] }
  | { type: 'roles'; passed: number[]; taken: number[] }
  | { type: 'only'; column: number; kinds: Array<{ domain: string; n: number }> }

export interface KindRow {
  domain: string
  total: number
  solved: number[]
  /** Tasks of this kind that only this column solved. */
  only: number[]
  /** One entry per task, in the same order for every column: who solved it. */
  tasks: boolean[][]
}

export interface Comparison {
  columns: ModelRow[]
  rows: CompareRow[]
  /** Tasks every column was graded on under the same check. */
  sharedTasks: number
  sharedSolved: number[]
  /** 95% intervals of the shared pass rates; empty when no task is shared. */
  sharedIntervals: Array<{ lo: number; hi: number }>
  /** Solved by every column / by none. */
  allSolved: number
  noneSolved: number
  kinds: KindRow[]
  warnings: Warning[]
  facts: Fact[]
}

/** Tasks all results can be compared on: graded in each, minus checks that changed between versions. */
export function sharedTaskIds(results: ExamResult[]): string[] {
  if (!results.length) return []
  const exams = new Set<ExamInfo>(results.map((r) => r.exam))
  const changed = new Set<string>()
  if (exams.size > 1) for (const e of exams) for (const t of e.changedSince) changed.add(t)
  return Object.keys(results[0].verdicts)
    .filter((t) => !changed.has(t) && results.every((r) => t in r.verdicts))
}

const blank = (): CompareCell => ({ value: null, text: null, mark: null })

function markRow(cells: CompareCell[], better: 'high' | 'low', withInterval = false) {
  const best = bestOf(cells.map((c, i) => ({
    id: String(i),
    value: c.value,
    ...(withInterval && c.count ? interval(c.count.solved, c.count.of) : {}),
  })), better)
  for (const id of best) cells[Number(id)].mark = best.length === 1 ? 'best' : 'tie'
}

function row(id: string, group: GroupId, cells: CompareCell[]): CompareRow {
  const words = cells.map((c) => (c.role ?? c.text ?? (c.count ? `${c.count.solved}/${c.count.of}` : c.value)))
  const allTie = cells.every((c) => c.mark === 'tie')
  return {
    id,
    group,
    cells,
    differs: new Set(words).size > 1 && !allTie,
    empty: words.every((w) => w === null) || cells.every((c) => c.role === 'untested'),
  }
}

export function compareRows(columns: ModelRow[], taskDomains: Record<string, string>): Comparison {
  const rows: CompareRow[] = []
  const numeric = (id: string, group: GroupId, better: 'high' | 'low' | null, pick: (c: ModelRow) => Partial<CompareCell>, withInterval = false) => {
    const cells = columns.map((c) => ({ ...blank(), ...pick(c) }))
    if (better) markRow(cells, better, withInterval)
    rows.push(row(id, group, cells))
  }
  const words = (id: string, group: GroupId, pick: (c: ModelRow) => string | null) =>
    rows.push(row(id, group, columns.map((c) => ({ ...blank(), text: pick(c) }))))
  const measure = (id: MeasureId, group: GroupId) =>
    numeric(id, group, MEASURE_SPECS[id].better, (c) => ({ value: c.readings[id].value, reading: c.readings[id] }))

  // --- tasks every column was graded on
  const tasks = sharedTaskIds(columns.map((c) => c.result))
  const solves = columns.map((c) => new Set(tasks.filter((t) => c.result.verdicts[t] === 'PASS')))
  const sharedSolved = solves.map((s) => s.size)
  const domains = new Map<string, KindRow>()
  let allSolved = 0
  let noneSolved = 0
  for (const t of tasks) {
    const domain = taskDomains[t] ?? '_unknown'
    const kind = domains.get(domain) ?? { domain, total: 0, solved: columns.map(() => 0), only: columns.map(() => 0), tasks: [] }
    kind.total += 1
    const who = columns.map((_, i) => i).filter((i) => solves[i].has(t))
    who.forEach((i) => { kind.solved[i] += 1 })
    kind.tasks.push(columns.map((_, i) => solves[i].has(t)))
    if (who.length === 1 && columns.length > 1) kind.only[who[0]] += 1
    if (who.length === columns.length) allSolved += 1
    if (who.length === 0) noneSolved += 1
    domains.set(domain, kind)
  }
  // Easiest tasks first inside a kind, so the marks that differ sit together at the end.
  for (const k of domains.values()) k.tasks.sort((a, b) => b.filter(Boolean).length - a.filter(Boolean).length)
  const kinds = [...domains.values()].sort((a, b) => b.total - a.total || a.domain.localeCompare(b.domain))

  // --- rows
  // Rates from exams without a common task are shown, but none of them is called best or a tie.
  numeric('pass', 'quality', tasks.length ? 'high' : null, (c) => ({
    value: c.result.rate,
    count: { solved: c.result.passed, of: c.result.graded },
  }), true)
  const sameBasis = new Set(columns.map((c) => `${c.result.exam.version}|${c.result.graded}`)).size === 1
  if (tasks.length && !sameBasis) {
    numeric('shared', 'quality', 'high', (c) => {
      const solved = sharedSolved[columns.indexOf(c)]
      return { value: solved / tasks.length, count: { solved, of: tasks.length } }
    }, true)
  }
  words('standing', 'quality', (c) => c.standing)

  measure('solved', 'speed')
  measure('toks', 'speed')
  numeric('minutes', 'speed', 'low', (c) => ({ value: c.result.minutesPerTask }))
  words('runsOn', 'speed', (c) => c.setup.machine ?? c.setup.servedBy)

  measure('cost', 'cost')
  words('billing', 'cost', (c) => (c.setup.billing === 'local' && c.readings.cost.value === null ? 'own' : c.setup.billing))
  measure('tokens', 'cost')

  for (const role of ROLES) {
    rows.push(row(role, 'roles', columns.map((c) => ({
      ...blank(), role: c.model.roles.find((r) => r.role === role)?.state ?? 'untested',
    }))))
  }

  for (const k of kinds) {
    if (k.domain === '_unknown') continue
    numeric(k.domain, 'kinds', 'high', (c) => {
      const solved = k.solved[columns.indexOf(c)]
      return { value: solved / k.total, count: { solved, of: k.total } }
    }, true)
  }

  words('place', 'setup', (c) => c.setup.place)
  words('engine', 'setup', (c) => c.setup.engine)
  words('quant', 'setup', (c) => c.setup.quant)
  measure('weights', 'setup')
  words('draft', 'setup', (c) => c.setup.draft)
  words('thinking', 'setup', (c) => c.setup.thinking)
  words('effort', 'setup', (c) => c.setup.effort)
  words('client', 'setup', (c) => c.setup.client && [c.setup.client, c.setup.clientVersion].filter(Boolean).join(' '))

  numeric('pickedFrom', 'dates', null, (c) => ({ value: c.pickedFrom }))
  words('exam', 'dates', (c) => c.result.exam.label)
  words('tested', 'dates', (c) => c.result.date)
  words('released', 'dates', (c) => c.model.released)

  return {
    columns, rows, sharedTasks: tasks.length, sharedSolved,
    sharedIntervals: tasks.length ? sharedSolved.map((n) => interval(n, tasks.length)) : [],
    allSolved, noneSolved, kinds,
    warnings: columns.length > 1 ? warningsOf(columns, tasks.length) : [],
    facts: columns.length > 1 ? factsOf(columns, tasks.length, sharedSolved, kinds) : [],
  }
}

function warningsOf(columns: ModelRow[], shared: number): Warning[] {
  const out: Warning[] = []
  const at = (test: (c: ModelRow) => boolean) => columns.flatMap((c, i) => (test(c) ? [i] : []))
  const labels = [...new Set(columns.map((c) => c.result.exam.label))]
  if (!shared) out.push({ type: 'noSharedTasks', columns: at((c) => c.result.exam.relation === 'other') })
  else if (labels.length > 1) out.push({ type: 'examVersions', labels, shared })
  const partial = at((c) => c.standing === 'partial')
  if (partial.length) out.push({ type: 'partial', columns: partial })
  const clients = [...new Set(columns.map((c) => c.setup.client).filter((c): c is string => c !== null))]
  if (clients.length > 1) out.push({ type: 'clients', clients })
  if (new Set(columns.map((c) => c.setup.place)).size > 1) out.push({ type: 'places' })
  const most = columns.reduce((top, c, i) => (c.pickedFrom > columns[top].pickedFrom ? i : top), 0)
  const least = Math.min(...columns.map((c) => c.pickedFrom))
  if (columns[most].pickedFrom >= 10 && columns[most].pickedFrom >= 3 * least) {
    out.push({ type: 'luck', column: most, of: columns[most].pickedFrom })
  }
  const unchecked = at((c) => c.result.logCheck === 'not_checked')
  if (unchecked.length) out.push({ type: 'unchecked', columns: unchecked })
  return out
}

function factsOf(columns: ModelRow[], total: number, solved: number[], kinds: KindRow[]): Fact[] {
  const out: Fact[] = []
  const all = columns.map((_, i) => i)
  if (total) {
    const order = [...all].sort((a, b) => solved[b] - solved[a])
    const top = interval(solved[order[0]], total)
    out.push({
      type: 'solved', order, solved, total,
      behind: order.slice(1).filter((i) => !overlaps(interval(solved[i], total), top)),
    })
  }
  for (const id of ['solved', 'cost'] as const) {
    const { better } = MEASURE_SPECS[id]
    const values = columns.map((c) => c.readings[id].value)
    const best = bestOf(values.map((value, i) => ({ id: String(i), value })), better).map(Number)
    if (!best.length) continue
    best.sort((a, b) => (better === 'high' ? values[b]! - values[a]! : values[a]! - values[b]!))
    const top = values[best[0]]!
    out.push({
      type: 'ratio', measure: id, best, value: top,
      others: all.filter((i) => values[i] !== null && !best.includes(i))
        .map((column) => ({ column, times: better === 'high' ? top / values[column]! : values[column]! / top })),
      missing: all.filter((i) => values[i] === null),
    })
  }
  const taken = columns.map((c) => c.model.roles.filter((r) => r.state !== 'untested').length)
  if (taken.some((n) => n > 0)) out.push({ type: 'roles', passed: columns.map((c) => c.model.rolesPassed), taken })
  for (const column of all) {
    const list = kinds.filter((k) => k.only[column] > 0).map((k) => ({ domain: k.domain, n: k.only[column] }))
    if (list.length) out.push({ type: 'only', column, kinds: list })
  }
  return out
}
