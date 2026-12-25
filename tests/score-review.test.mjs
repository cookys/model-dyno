// The reviewed score table: the published file adds up, and the page shows its three kinds of note.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { SCORE_REVIEW_SCHEMA, reviewRows } from '../src/lib/scoreReview.ts'
import { STRINGS } from '../src/lib/strings.ts'

const text = readFileSync(new URL('../public/public-bundles/score-review.json', import.meta.url), 'utf8')
const review = JSON.parse(text)
const { ranked, unranked } = reviewRows(review)
const sum = (rows, f) => rows.reduce((n, r) => n + f(r), 0)

test('the totals are those of the rows', () => {
  const t = review.totals
  assert.equal(review.schema, SCORE_REVIEW_SCHEMA)
  assert.deepEqual([ranked.length, unranked.length], [t.ranked, t.models - t.ranked])
  assert.equal(new Set(ranked.map((r) => r.group)).size, t.groups)
  assert.equal(sum(ranked, (r) => r.passed), t.passed)
  assert.equal(t.not_needed + t.verified + t.partly + t.unverifiable, t.passed)
  assert.equal(sum(Object.values(t.unranked_why), (n) => n), unranked.length)
})

test('a group is one score, and a better group is a higher score', () => {
  for (const [i, r] of ranked.entries()) {
    const next = ranked[i + 1]
    if (next) assert.equal(next.group === r.group ? 0 : 1, Math.sign(r.passed - next.passed), `${r.model} and ${next.model}`)
    assert.equal(r.passed, r.passed_without_seen8 + r.passed_seen8, r.model)
  }
})

test('read solutions are noted on seven answers and nothing is deducted', () => {
  assert.equal(sum(review.rows, (r) => r.read_solution), 7)
  assert.equal(review.rows.find((r) => r.model === 'GPT-5.6 Luna').passed, 31)
  assert.ok(review.rows.every((r) => (r.log_check === 'not_covered') === (r.runner === 'own')))
})

test('every code in the file has words in both languages', () => {
  for (const s of Object.values(STRINGS)) {
    for (const r of review.rows) {
      for (const x of r.reasons) assert.ok(s.review.reason[x], x)
      for (const m of r.missing) assert.ok(s.review.missingWhy[m.why], m.why)
      if (r.thinking !== null) assert.ok(s.review.thinking[r.thinking], r.thinking)
    }
  }
})

test('the file holds names, numbers and codes only', () => {
  assert.doesNotMatch(text, /[\\/]|https?:|\d+\.\d+\.\d+\.\d+|results-|survey-|[一-鿿]/)
  for (const r of review.rows) for (const m of r.missing) assert.match(m.task_id, /^t-[0-9a-f]{16}$/)
})
