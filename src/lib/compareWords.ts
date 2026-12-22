/**
 * Turns the facts of a comparison into sentences. A model is written as a token, `⟦2⟧`,
 * which the page replaces with its letter and name.
 */

import type { Comparison, Fact, Warning } from './modelCompare'
import type { Strings } from './strings'
import type { Lang } from './pageState'
import { domainLabel } from './domains.ts'
import { formatMeasure, formatTimes } from './format.ts'

export const nameToken = (i: number) => `⟦${i}⟧`
/** Text and model tokens, in order. */
export const splitTokens = (text: string): Array<string | number> =>
  text.split(/(⟦\d⟧)/).filter(Boolean).map((part) => (/^⟦\d⟧$/.test(part) ? Number(part[1]) : part))

const names = (columns: number[], s: Strings) => {
  const list = columns.map(nameToken)
  return list.length < 2 ? list.join('') : list.slice(0, -1).join(s.facts.listComma) + s.facts.and + list[list.length - 1]
}

function factText(f: Fact, s: Strings, lang: Lang): string {
  const w = s.facts
  if (f.type === 'solved') {
    const most = f.solved[f.order[0]]
    const top = f.order.filter((i) => f.solved[i] === most)
    const rest = f.order.filter((i) => f.solved[i] !== most)
    if (!rest.length) return w.solvedEven(most, f.total)
    const others = rest.map((i) => w.pair(f.solved[i], nameToken(i))).join(w.comma)
    return f.behind.length
      ? w.solvedLead(names(top, s), most, f.total, others, names(f.behind, s))
      : w.solvedTie(names(top, s), most, f.total, others)
  }
  if (f.type === 'ratio') {
    const speed = f.measure === 'solved'
    const value = formatMeasure(f.measure, f.value)!
    const tie = f.best.length > 1
    const head = speed
      ? (tie ? w.fastTie : w.fastest)(names(f.best, s), value)
      : (tie ? w.cheapTie : w.cheapest)(names(f.best, s), value)
    const others = f.others.map((o) => (speed ? w.timesFast : w.timesCheap)(formatTimes(o.times), nameToken(o.column)))
    const missing = f.missing.length ? w.space + (speed ? w.missingSpeed : w.missingCost)(names(f.missing, s)) : ''
    return [head, ...others].join(w.comma) + w.stop + missing
  }
  if (f.type === 'roles') return w.roles(f.taken.map((taken, i) => w.rolesOne(nameToken(i), f.passed[i], taken)).join(w.comma))
  const total = f.kinds.reduce((n, k) => n + k.n, 0)
  return w.only(nameToken(f.column), total, f.kinds.map((k) => w.onlyKind(k.n, domainLabel(k.domain)[lang], f.kinds.length === 1)).join(w.comma))
}

function warningText(w: Warning, s: Strings): string {
  switch (w.type) {
    case 'examVersions': return s.warn.examVersions(w.labels.join(s.facts.listComma), w.shared)
    case 'noSharedTasks':
      return w.columns.length ? s.warn.otherExam(names(w.columns, s)) : s.warn.noSharedTasks
    case 'partial': return s.warn.partial(names(w.columns, s))
    case 'clients': return s.warn.clients(w.clients.map((c) => (c === 'own' ? s.ownClient : c)).join(s.facts.listComma))
    case 'places': return s.warn.places
    case 'luck': return s.warn.luck(nameToken(w.column), w.of)
    case 'unchecked': return s.warn.unchecked(names(w.columns, s))
  }
}

export const factLines = (c: Comparison, s: Strings, lang: Lang) => c.facts.map((f) => factText(f, s, lang))
export const warningLines = (c: Comparison, s: Strings) => c.warnings.map((w) => warningText(w, s))
