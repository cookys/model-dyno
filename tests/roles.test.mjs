// Role exams: a pass belongs to one way of running a model, and a failure is not a gap.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import { buildModelIndex } from '../src/lib/modelIndex.ts'
import { sanitizeQualificationFeed } from '../src/lib/qualificationFeed.ts'
import { ROLES, buildRoleExams, outcomesOf, standingsOf } from '../src/lib/roles.ts'

const entry = ({ engine = 'Alpha-1', runner = 'codex', effort = 'default', role = 'reviewer', status = 'qualified', date = '2026-08-01', checks = '40/42' } = {}) => ({
  default_id: `${engine}:${role}:${effort}:${date}`, role, status,
  seat: { engine, runner, role, effort },
  administration: { date },
  quality: { corpus_pass: checks },
  feed: { owner: 'someone', record_id: 'r1' },
})
const feedOf = (defaults, strikes = []) => {
  const { feed_url, ...sample } = JSON.parse(readFileSync(new URL('./fixtures/qualification-feed.sample.json', import.meta.url), 'utf8'))
  return sanitizeQualificationFeed({ ...sample, feed_url, defaults, strikes })
}
const standings = (...entries) => {
  const exams = [...buildRoleExams(feedOf(entries)).values()].flat()
  return Object.fromEntries(standingsOf(exams).map((r) => [r.role, r]))
}

test('a role failed at one effort and passed at another says which is which', () => {
  const { reviewer } = standings(
    entry({ effort: 'default', status: 'failed', date: '2026-08-17' }),
    entry({ effort: 'high', date: '2026-10-14' }),
    entry({ effort: 'low', date: '2026-10-14' }),
  )
  assert.equal(reviewer.state, 'mixed')
  assert.deepEqual(outcomesOf(reviewer).map((o) => [o.passed, o.ways.map((w) => w.effort), o.date]), [
    [true, ['low', 'high'], '2026-10-14'],
    [false, ['default'], '2026-08-17'],
  ])
})

test('a role with only failures is failed; a role never examined is untested', () => {
  const s = standings(entry({ status: 'failed' }))
  assert.equal(s.reviewer.state, 'failed')
  assert.deepEqual(ROLES.filter((r) => r !== 'reviewer').map((r) => s[r].state), Array(5).fill('untested'))
})

test('the newer exam of the same way of running it counts, pass or fail; the older one stays listed', () => {
  const passThenFail = standings(entry({ date: '2026-08-01' }), entry({ status: 'failed', date: '2026-09-01' })).reviewer
  assert.equal(passThenFail.state, 'failed')
  assert.deepEqual(passThenFail.exams.map((e) => [e.passed, e.replaced]), [[false, false], [true, true]])
  assert.equal(passThenFail.exams[1].adopt, null, 'a result that no longer counts cannot be adopted')

  assert.equal(standings(entry({ status: 'failed', date: '2026-08-01' }), entry({ date: '2026-09-01' })).reviewer.state, 'passed')
  assert.equal(standings(entry(), entry({ status: 'failed' })).reviewer.state, 'failed', 'same day: the later entry is the newer one')
})

test('the client is named only where a role was examined in more than one', () => {
  const one = outcomesOf(standings(entry({ effort: 'low' }), entry({ effort: 'high' })).reviewer)
  assert.equal(one[0].nameClient, false)
  const two = outcomesOf(standings(entry(), entry({ runner: 'grok', status: 'failed' })).reviewer)
  assert.deepEqual(two.map((o) => [o.nameClient, o.ways[0].client]), [[true, 'Codex CLI'], [true, 'Grok CLI']])
})

test('a rule broken in real use marks the exam it belongs to', () => {
  const feed = feedOf([entry(), entry({ role: 'owner' })], [{ engine: 'Alpha-1', runner: 'codex', role: 'reviewer', effort: 'default' }])
  const exams = [...buildRoleExams(feed).values()].flat()
  assert.deepEqual(exams.map((e) => [e.role, e.struck]), [['reviewer', true], ['owner', false]])
})

test('the published role exams: every one of them is on exactly one row', () => {
  const raw = JSON.parse(readFileSync(new URL('../public/public-bundles/qualification-feed.json', import.meta.url), 'utf8'))
  const feed = sanitizeQualificationFeed(raw)
  assert.ok(feed, 'the published feed must be readable')
  assert.ok(raw.defaults.length > 0)
  assert.deepEqual([...new Set(raw.defaults.map((e) => e.role))].filter((r) => !ROLES.includes(r)), [], 'a role this page does not know')

  const index = buildModelIndex({ cells: [], meta: null, qualification: feed })
  const shown = index.roleRows.flatMap((row) => row.roles.flatMap((r) => r.exams))
  assert.equal(shown.length, raw.defaults.length)
  assert.equal(shown.filter((e) => e.passed).length, raw.defaults.filter((e) => e.status === 'qualified').length)
  assert.equal(new Set(index.roleRows.map((r) => r.name)).size, index.roleRows.length, 'one model on two rows')
})
