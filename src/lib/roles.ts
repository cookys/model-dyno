/**
 * Role exams. A pass belongs to one way of running a model: the client it ran in and the
 * reasoning effort. Every exam on record is kept, and the newest one per way counts.
 */

import type { QualificationEntry, QualificationFeed } from './qualificationFeed'
import { adoptCommand, strikesForEntry } from './qualificationFeed.ts'
import { modelIdentity } from './names.ts'

/** The six roles, in display order. */
export const ROLES = ['implementer', 'reviewer', 'owner', 'verification_author', 'consult', 'discuss'] as const
export type Role = (typeof ROLES)[number]

/** `mixed`: passed in one way of running it, failed in another. `untested` is never "failed". */
export type RoleState = 'passed' | 'mixed' | 'failed' | 'untested'

export interface CheckCount { passed: number; total: number }

/** One exam, as it was given. */
export interface RoleExam {
  modelId: string
  role: Role
  /** The model as the exam named it. */
  engine: string
  client: string | null
  /** `default` = the client's own setting. null = not recorded. */
  effort: string | null
  passed: boolean
  date: string | null
  checks: CheckCount | null
  /** The same exam repeated, one count per run. */
  repeats: CheckCount[]
  /** A newer exam of the same way of running it exists; that one counts. */
  replaced: boolean
  evidenceUrl: string | null
  recordId: string | null
  legacy: boolean
  /** A rule was broken in real use after the exam. */
  struck: boolean
  /** Takes over this result in autopilot. Only for a pass that still counts. */
  adopt: string | null
}

export interface RoleStanding {
  role: Role
  state: RoleState
  /** Those that count first, then newest first. */
  exams: RoleExam[]
}

/** What the feed's runner names stand for. Some models were run in the same client by two routes. */
const CLIENTS: Record<string, string> = {
  'claude-native': 'Claude Code', 'cc-shim': 'Claude Code', local: 'Claude Code', 'anthropic-compatible': 'API',
  codex: 'Codex CLI', 'codex-cli': 'Codex CLI', grok: 'Grok CLI', kimi: 'Kimi CLI', opencode: 'OpenCode', agy: 'agy CLI', qoderclicn: 'Qoder CLI',
}

function modelIdOf(entry: QualificationEntry): string {
  const id = modelIdentity(entry.seat.engine).id
  if (!/^(opus|sonnet|haiku)$/.test(id)) return id
  const version = entry.administration.model_version
  return version && /\d/.test(version) ? modelIdentity(version.replace(/-\d{8}$/, '')).id : id
}

function checksOf(entry: QualificationEntry): CheckCount | null {
  const m = /^(\d+)\s*\/\s*(\d+)$/.exec(String(entry.quality?.corpus_pass ?? ''))
  return m ? { passed: Number(m[1]), total: Number(m[2]) } : null
}

const wayOf = (e: RoleExam): string => `${e.client}|${e.effort}`

/** Every exam in the feed, per model. */
export function buildRoleExams(feed: Pick<QualificationFeed, 'defaults' | 'strikes' | 'feed_url'> | null | undefined): Map<string, RoleExam[]> {
  const out = new Map<string, RoleExam[]>()
  for (const entry of feed?.defaults ?? []) {
    const role = ROLES.find((r) => r === entry.role)
    if (!role) continue
    const modelId = modelIdOf(entry)
    const passed = entry.status === 'qualified'
    const list = out.get(modelId) ?? []
    list.push({
      modelId,
      role,
      engine: entry.seat.engine,
      client: CLIENTS[entry.seat.runner] ?? entry.seat.runner,
      effort: entry.seat.effort ?? modelIdentity(entry.seat.engine).effort,
      passed,
      date: entry.administration.date?.slice(0, 10) ?? null,
      checks: checksOf(entry),
      repeats: entry.repeats,
      replaced: false,
      evidenceUrl: entry.feed.evidence_url,
      recordId: entry.feed.record_id,
      legacy: entry.feed.legacy,
      struck: strikesForEntry(feed!, entry).length > 0,
      adopt: passed ? adoptCommand(feed!, entry) : null,
    })
    out.set(modelId, list)
  }
  return out
}

/** The six roles of one model. Of two exams on one day the later entry in the feed is the newer. */
export function standingsOf(exams: RoleExam[]): RoleStanding[] {
  return ROLES.map((role): RoleStanding => {
    const list = exams.filter((e) => e.role === role).reverse().sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
    const seen = new Set<string>()
    const marked = list.map((e) => {
      const replaced = seen.has(wayOf(e))
      seen.add(wayOf(e))
      return replaced ? { ...e, replaced, adopt: null } : e
    })
    const counted = marked.filter((e) => !e.replaced)
    const passes = counted.filter((e) => e.passed).length
    return {
      role,
      state: !counted.length ? 'untested' : passes === counted.length ? 'passed' : passes ? 'mixed' : 'failed',
      exams: [...counted.filter((e) => e.passed), ...counted.filter((e) => !e.passed), ...marked.filter((e) => e.replaced)],
    }
  })
}

/** A role counts as passed when at least one way of running the model passed it. */
export const hasPass = (state: RoleState): boolean => state === 'passed' || state === 'mixed'

export interface RoleOutcome {
  passed: boolean
  /** The ways of running it, lowest effort first. */
  ways: Array<{ client: string | null; effort: string | null }>
  /** Clients differ inside this role, so the client has to be named. */
  nameClient: boolean
  /** Newest exam in the group. */
  date: string | null
}

const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max', 'default']
const effortRank = (e: string | null) => (e === null ? 99 : EFFORTS.indexOf(e))

/** What a cell prints: which ways passed, and which failed. */
export function outcomesOf(r: RoleStanding): RoleOutcome[] {
  const counted = r.exams.filter((e) => !e.replaced)
  const nameClient = new Set(counted.map((e) => e.client)).size > 1
  return [true, false].map((passed): RoleOutcome => {
    const group = counted.filter((e) => e.passed === passed)
    const ways = new Map(group.map((e) => [nameClient ? wayOf(e) : e.effort, { client: e.client, effort: e.effort }]))
    return {
      passed,
      ways: [...ways.values()].sort((a, b) => effortRank(a.effort) - effortRank(b.effort)),
      nameClient,
      date: group.reduce<string | null>((d, e) => ((e.date ?? '') > (d ?? '') ? e.date : d), null),
    }
  }).filter((o) => o.ways.length > 0)
}
