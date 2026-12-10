import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

import {
  DEFAULT_RANK_SORT_DIR,
  nextRankSort,
  sortRankRows,
} from '../src/lib/rankSort.ts'

const root = new URL('..', import.meta.url).pathname

const FIXTURE = [
  {
    canonical: 'beta-model',
    passed: 28,
    graded: 34,
    rankScore: 0.70,
    medWallMin: 4.5,
    solvedPerHour: 12.0,
    tokPerSolved: 8000,
    usdPerSolved: 0.45,
    priceKnown: true,
    scoredAt: '2026-10-05',
  },
  {
    canonical: 'alpha-model',
    passed: 30,
    graded: 34,
    rankScore: 0.75,
    medWallMin: 2.0,
    solvedPerHour: 24.5,
    tokPerSolved: 4200,
    usdPerSolved: 0.12,
    priceKnown: true,
    scoredAt: '2026-12-01',
  },
  {
    canonical: 'gamma-unpriced',
    passed: 25,
    graded: 34,
    rankScore: 0.60,
    medWallMin: null,
    solvedPerHour: null,
    tokPerSolved: null,
    usdPerSolved: 0.01, // must sink when priceKnown is false
    priceKnown: false,
    scoredAt: null,
  },
  {
    canonical: 'delta-model',
    passed: 32,
    graded: 34,
    rankScore: 0.82,
    medWallMin: 8.0,
    solvedPerHour: 6.5,
    tokPerSolved: 19500,
    usdPerSolved: 1.80,
    priceKnown: true,
    scoredAt: '2026-09-12',
  },
]

test('sortRankRows: all 7 columns sort asc and desc with nulls always last', () => {
  // 1. Score
  assert.deepEqual(
    sortRankRows(FIXTURE, 'score', 'desc').map((r) => r.canonical),
    ['delta-model', 'alpha-model', 'beta-model', 'gamma-unpriced'],
  )
  assert.deepEqual(
    sortRankRows(FIXTURE, 'score', 'asc').map((r) => r.canonical),
    ['gamma-unpriced', 'beta-model', 'alpha-model', 'delta-model'],
  )

  // 2. Model
  assert.deepEqual(
    sortRankRows(FIXTURE, 'model', 'asc').map((r) => r.canonical),
    ['alpha-model', 'beta-model', 'delta-model', 'gamma-unpriced'],
  )
  assert.deepEqual(
    sortRankRows(FIXTURE, 'model', 'desc').map((r) => r.canonical),
    ['gamma-unpriced', 'delta-model', 'beta-model', 'alpha-model'],
  )

  // 3. Time per task (null always last in both asc and desc)
  assert.deepEqual(
    sortRankRows(FIXTURE, 'time', 'asc').map((r) => r.canonical),
    ['alpha-model', 'beta-model', 'delta-model', 'gamma-unpriced'],
  )
  assert.deepEqual(
    sortRankRows(FIXTURE, 'time', 'desc').map((r) => r.canonical),
    ['delta-model', 'beta-model', 'alpha-model', 'gamma-unpriced'],
  )

  // 4. Solved/hr (null always last in both asc and desc)
  assert.deepEqual(
    sortRankRows(FIXTURE, 'solvedPerHour', 'desc').map((r) => r.canonical),
    ['alpha-model', 'beta-model', 'delta-model', 'gamma-unpriced'],
  )
  assert.deepEqual(
    sortRankRows(FIXTURE, 'solvedPerHour', 'asc').map((r) => r.canonical),
    ['delta-model', 'beta-model', 'alpha-model', 'gamma-unpriced'],
  )

  // 5. tok/solved (null always last in both asc and desc)
  assert.deepEqual(
    sortRankRows(FIXTURE, 'tokPerSolved', 'asc').map((r) => r.canonical),
    ['alpha-model', 'beta-model', 'delta-model', 'gamma-unpriced'],
  )
  assert.deepEqual(
    sortRankRows(FIXTURE, 'tokPerSolved', 'desc').map((r) => r.canonical),
    ['delta-model', 'beta-model', 'alpha-model', 'gamma-unpriced'],
  )

  // 6. $/solved (unpriced cells with priceKnown=false always last in both asc and desc)
  assert.deepEqual(
    sortRankRows(FIXTURE, 'usdPerSolved', 'asc').map((r) => r.canonical),
    ['alpha-model', 'beta-model', 'delta-model', 'gamma-unpriced'],
  )
  assert.deepEqual(
    sortRankRows(FIXTURE, 'usdPerSolved', 'desc').map((r) => r.canonical),
    ['delta-model', 'beta-model', 'alpha-model', 'gamma-unpriced'],
  )

  // 7. Date (null always last in both asc and desc)
  assert.deepEqual(
    sortRankRows(FIXTURE, 'date', 'desc').map((r) => r.canonical),
    ['alpha-model', 'beta-model', 'delta-model', 'gamma-unpriced'],
  )
  assert.deepEqual(
    sortRankRows(FIXTURE, 'date', 'asc').map((r) => r.canonical),
    ['delta-model', 'beta-model', 'alpha-model', 'gamma-unpriced'],
  )
})

test('nextRankSort: toggles active column dir and uses column default on column switch', () => {
  assert.deepEqual(nextRankSort('score', 'desc', 'score'), { key: 'score', dir: 'asc' })
  assert.deepEqual(nextRankSort('score', 'asc', 'score'), { key: 'score', dir: 'desc' })
  for (const col of Object.keys(DEFAULT_RANK_SORT_DIR)) {
    if (col === 'score') continue
    assert.deepEqual(nextRankSort('score', 'desc', col), {
      key: col,
      dir: DEFAULT_RANK_SORT_DIR[col],
    })
  }
})

test('V1Rank.vue wires interactive sort buttons, aria-sort, and score-leader trophy', () => {
  const src = readFileSync(join(root, 'src/views/v1/V1Rank.vue'), 'utf8')
  for (const col of ['model', 'score', 'time', 'solvedPerHour', 'tokPerSolved', 'usdPerSolved', 'date']) {
    assert.ok(src.includes(`ariaSort('${col}')`), `missing aria-sort binding for ${col}`)
    assert.ok(src.includes(`toggleSort('${col}')`), `missing toggleSort click handler for ${col}`)
  }
  assert.ok(src.includes('r.isScoreLeader || r.tie'), 'trophy must track score leader rather than display row index 0')
  assert.ok(!src.includes('i === 0 || r.tie'), 'trophy must not depend on sorted display row index')
})
