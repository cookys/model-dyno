/**
 * The /next pages keep all their state in the address, so a link reproduces the view.
 * Only what differs from the default is written.
 */

import {
  MEASURES, NO_FILTER, ROLES, bestOf, defaultDir, leadersByPass, selectRows, sortRows,
  type MatrixRole, type MeasureId, type ModelFilter, type ModelIndex, type ModelRecord, type ModelRow,
  type Setup, type Sort, type SortKey, representativeRow, rowOf,
} from './modelIndex.ts'

export type Lang = 'en' | 'zh'

export const COLUMNS = ['pass', 'solved', 'toks', 'cost', 'tokens', 'weights', 'roles', 'released', 'tested'] as const
export type ColumnId = (typeof COLUMNS)[number]
const BASE_COLUMNS: ColumnId[] = ['pass', 'solved', 'cost', 'roles', 'tested']

export const MAX_SELECTED = 5

/** A picked result. `code` names one setup; null means "the one that stands for the model". */
export interface Picked { id: string; code: string | null }

export interface PageState extends ModelFilter {
  lang: Lang | null
  x: MeasureId
  y: MeasureId
  sort: Sort
  /** null = the default set. */
  cols: ColumnId[] | null
  /** Slots: a slot keeps its colour and letter when another one is emptied. */
  sel: Array<Picked | null>
  /** Model whose other setups are listed open in the table. */
  openRow: string | null
  /** Phone only: list or chart. */
  view: 'list' | 'chart'
  /** Compare: only rows that differ. */
  diff: boolean
}

export const DEFAULT_STATE: PageState = {
  ...NO_FILTER, lang: null, x: 'solved', y: 'pass', sort: { key: 'pass', dir: 'desc' },
  cols: null, sel: [], openRow: null, view: 'list', diff: false,
}

type Query = Record<string, unknown>
const SORT_KEYS: readonly string[] = [...MEASURES, 'name', 'roles', 'tested']

const one = (q: Query, key: string): string | null => {
  const v = Array.isArray(q[key]) ? (q[key] as unknown[])[0] : q[key]
  return typeof v === 'string' && v !== '' ? v : null
}
const oneOf = <T extends string>(v: string | null, allowed: readonly T[]): T | null =>
  v !== null && (allowed as readonly string[]).includes(v) ? (v as T) : null
const listOf = <T extends string>(v: string | null, allowed: readonly T[]): T[] =>
  allowed.filter((a) => (v ?? '').split(',').includes(a))
const positive = (v: string | null, max: number): number | null => {
  const n = Number(v)
  return v !== null && Number.isFinite(n) && n > 0 && n <= max ? n : null
}
const month = (v: string | null): string | null => (v && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? v : null)

function parseSort(v: string | null): Sort {
  if (!v) return DEFAULT_STATE.sort
  const key = oneOf(v.replace(/^[-+]/, ''), SORT_KEYS) as SortKey | null
  if (!key) return DEFAULT_STATE.sort
  return { key, dir: v.startsWith('-') ? 'desc' : 'asc' }
}

export function parsePicked(v: string): Picked | null {
  const [id, code] = v.split('~')
  return id ? { id, code: code || null } : null
}
export const pickedText = (p: Picked | null): string => (p ? (p.code ? `${p.id}~${p.code}` : p.id) : '')

export function parseState(q: Query): PageState {
  const sel = (one(q, 'sel') ?? '').split(',').slice(0, MAX_SELECTED).map(parsePicked)
  while (sel.length && !sel[sel.length - 1]) sel.pop()
  const cols = one(q, 'cols')
  return {
    lang: oneOf(one(q, 'lang'), ['en', 'zh'] as const),
    place: oneOf(one(q, 'on'), ['local', 'cloud'] as const),
    fitGb: positive(one(q, 'fit'), 4096),
    open: one(q, 'open') === '1',
    minPass: positive(one(q, 'min'), 100),
    roles: listOf(one(q, 'roles'), ROLES),
    releasedSince: month(one(q, 'released')),
    testedSince: month(one(q, 'tested')),
    q: one(q, 'q') ?? '',
    x: oneOf(one(q, 'x'), MEASURES) ?? DEFAULT_STATE.x,
    y: oneOf(one(q, 'y'), MEASURES) ?? DEFAULT_STATE.y,
    sort: parseSort(one(q, 'sort')),
    cols: cols === null ? null : listOf(cols, COLUMNS),
    sel,
    openRow: one(q, 'row'),
    view: one(q, 'view') === 'chart' ? 'chart' : 'list',
    diff: one(q, 'diff') === '1',
  }
}

export function stateToQuery(s: PageState): Record<string, string> {
  const out: Record<string, string> = {}
  const put = (key: string, v: string | number | null | false | undefined) => {
    if (v !== null && v !== undefined && v !== false && v !== '') out[key] = String(v)
  }
  put('lang', s.lang)
  put('on', s.place)
  put('fit', s.fitGb)
  put('open', s.open && '1')
  put('min', s.minPass)
  put('roles', s.roles.join(','))
  put('released', s.releasedSince)
  put('tested', s.testedSince)
  put('q', s.q)
  put('x', s.x !== DEFAULT_STATE.x && s.x)
  put('y', s.y !== DEFAULT_STATE.y && s.y)
  const { key, dir } = s.sort
  if (key !== DEFAULT_STATE.sort.key || dir !== DEFAULT_STATE.sort.dir) put('sort', (dir === 'desc' ? '-' : '') + key)
  if (s.cols) out.cols = s.cols.join(',') || 'none'
  put('sel', s.sel.map(pickedText).join(','))
  put('row', s.openRow)
  put('view', s.view !== 'list' && s.view)
  put('diff', s.diff && '1')
  return out
}

/** Released joins the default columns as soon as the feed states a release date for any model. */
export function visibleColumns(s: PageState, index: ModelIndex): ColumnId[] {
  // The pass rate stays: it carries the exam version, which no ranking may be without.
  if (s.cols) return COLUMNS.filter((c) => c === 'pass' || s.cols!.includes(c))
  const hasRelease = index.models.some((m) => m.released !== null)
  return COLUMNS.filter((c) => BASE_COLUMNS.includes(c) || (c === 'released' && hasRelease))
}

/** What the list prints, line by line. The table and the phone list share it. */
export type ListLine =
  | { kind: 'model' | 'setup'; key: string; row: ModelRow }
  /** A link to the full list of setups. */
  | { kind: 'all'; key: string; row: ModelRow; n: number }
  /** Where the ranking ends. */
  | { kind: 'split'; key: string; n: number }

const MOST_SETUPS = 8

/** `rows` come sorted, ranked first. The opened model is followed by its other setups. */
export function listLines(rows: ModelRow[], openId: string | null): ListLine[] {
  const out: ListLine[] = []
  const unranked = rows.filter((r) => r.standing !== 'ranked')
  for (const row of rows) {
    if (row === unranked[0]) out.push({ kind: 'split', key: 'split', n: unranked.length })
    out.push({ kind: 'model', key: row.model.id, row })
    if (openId !== row.model.id) continue
    const others = row.model.setups.filter((x) => x !== row.setup)
    for (const x of others.slice(0, MOST_SETUPS)) out.push({ kind: 'setup', key: `${row.model.id}~${x.code}`, row: rowOf(row.model, x) })
    if (others.length > MOST_SETUPS) out.push({ kind: 'all', key: `${row.model.id}~all`, row, n: row.model.setups.length })
  }
  return out
}

export const activeFilterCount = (s: ModelFilter): number =>
  [s.place, s.fitGb, s.open, s.minPass, s.releasedSince, s.testedSince, s.q].filter(Boolean).length + (s.roles.length ? 1 : 0)

// ---------------------------------------------------------------------------
// Selection
// ---------------------------------------------------------------------------

export const selectedCount = (s: PageState): number => s.sel.filter(Boolean).length

/** Puts a result in the first free slot, or takes it out. A full tray stays as it is. */
export function togglePicked(sel: PageState['sel'], p: Picked): PageState['sel'] {
  const at = sel.findIndex((x) => x?.id === p.id && x.code === p.code)
  const next = [...sel]
  if (at >= 0) next[at] = null
  else {
    const free = next.findIndex((x) => x === null)
    if (free >= 0) next[free] = p
    else if (next.length < MAX_SELECTED) next.push(p)
  }
  while (next.length && !next[next.length - 1]) next.pop()
  return next
}

/** Shows another result in a slot. A result already in the tray is not added twice. */
export function replacePicked(sel: PageState['sel'], slot: number, p: Picked): PageState['sel'] {
  if (sel.some((x) => x?.id === p.id && x.code === p.code)) return sel
  return sel.map((x, i) => (i === slot ? p : x))
}

/** The pick for a row: the setup is named only when it is not the model's usual one. */
export function pickedFor(model: ModelRecord, setup: Setup): Picked {
  return { id: model.id, code: representativeRow(model)?.setup === setup ? null : setup.code }
}

export function rowOfPicked(index: ModelIndex, p: Picked): ModelRow | null {
  const model = index.byId.get(p.id)
  if (!model) return null
  const setup = p.code ? model.setups.find((s) => s.code === p.code) : null
  return setup ? rowOf(model, setup) : representativeRow(model)
}

// ---------------------------------------------------------------------------
// Questions people arrive with
// ---------------------------------------------------------------------------

export const QUESTIONS = ['strongest', 'fast', 'cheap', 'onegpu', 'roles'] as const
export type QuestionId = (typeof QUESTIONS)[number]

type View = Pick<PageState, 'x' | 'y' | 'sort'> & ModelFilter

const ask = (patch: Partial<ModelFilter>, key: SortKey, x: MeasureId): View =>
  ({ ...NO_FILTER, ...patch, sort: { key, dir: defaultDir(key) }, x, y: 'pass' })

/** "Still good" and "one GPU" are filters like any other, so the reader can see and change them. */
export const QUESTION_VIEWS: Record<QuestionId, View> = {
  strongest: ask({}, 'pass', 'solved'),
  fast: ask({ minPass: 80 }, 'solved', 'solved'),
  cheap: ask({}, 'cost', 'cost'),
  onegpu: ask({ place: 'local', fitGb: 32 }, 'pass', 'solved'),
  roles: ask({ roles: [...ROLES] as MatrixRole[] }, 'pass', 'solved'),
}

export function activeQuestion(s: PageState): QuestionId | null {
  return QUESTIONS.find((id) => {
    const v = QUESTION_VIEWS[id]
    return (Object.keys(v) as Array<keyof View>).every((k) => JSON.stringify(v[k]) === JSON.stringify(s[k]))
  }) ?? null
}

export interface Answer {
  id: QuestionId
  top: ModelRow | null
  /** Others the numbers cannot separate from the top one. */
  tied: number
  /** Models that fit the question. */
  count: number
}

/** The model at the head of each question's own list, with how many tie with it. */
export function answerTo(index: ModelIndex, id: QuestionId): Answer {
  const view = QUESTION_VIEWS[id]
  const key = view.sort.key
  const rows = sortRows(selectRows(index, view), view.sort)
    .filter((r) => r.standing === 'ranked' && (key !== 'cost' || r.readings.cost.value !== null))
  const top = rows[0] ?? null
  const tied = !top ? 0
    : key === 'solved' || key === 'cost'
      ? bestOf(rows.map((r) => ({ id: r.model.id, value: r.readings[key].value })), view.sort.dir === 'desc' ? 'high' : 'low').length - 1
      : leadersByPass(rows)!.tied.length
  return { id, top, tied: Math.max(0, tied), count: rows.length }
}
