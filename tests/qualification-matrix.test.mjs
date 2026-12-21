import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import test from 'node:test'
import ts from 'typescript'

const root = new URL('..', import.meta.url).pathname
const read = (path) => readFileSync(join(root, path), 'utf8')

// qualificationMatrix.ts is dependency-free by design so it can be transpiled and executed here
// (same contract as qualificationFeed.ts / qualification-feed.test.mjs).
async function loadModule() {
  const src = read('src/lib/qualificationMatrix.ts')
  const out = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const dir = mkdtempSync(join(tmpdir(), 'qual-matrix-'))
  const file = join(dir, 'qualificationMatrix.mjs')
  writeFileSync(file, out)
  return import(pathToFileURL(file).href)
}

// Minimal feed-shaped entry: only the fields the matrix reads.
function entry(overrides = {}) {
  return {
    default_id: overrides.default_id ?? 'd',
    role: overrides.role ?? 'implementer',
    status: overrides.status ?? 'qualified',
    seat: {
      engine: overrides.engine ?? 'engine-a',
      runner: overrides.runner ?? 'runner-a',
      role: overrides.role ?? 'implementer',
      effort: 'effort' in overrides ? overrides.effort : 'high',
    },
    administration: {
      date: 'date' in overrides ? overrides.date : '2026-01-01',
      qualified_at: null,
      corpus_version: overrides.corpus_version ?? 'corpus-v1',
      harness_version: null,
      runner_version: overrides.runner_version ?? 'runner-v1',
      prompt_config_hash: null,
      model_version: null,
      version_source: null,
    },
    quality: 'quality' in overrides ? overrides.quality : { corpus_pass: '20/20' },
    capability_score: 'capability_score' in overrides ? overrides.capability_score : 0.9,
    feed: {
      owner: 'test',
      origin_host: null,
      record_id: null,
      legacy: false,
      evidence_url: null,
      board_cell: 'board_cell' in overrides ? overrides.board_cell : 'cell-a',
      board_join: null,
    },
    board: null,
  }
}

const ROLES = ['implementer', 'reviewer', 'owner', 'verification_author', 'consult', 'discuss']

test('ROLES are the six roles, in display order', async () => {
  const m = await loadModule()
  assert.deepEqual([...m.ROLES], ROLES)
})

test('a newer failure replaces an older pass; the reverse too — status is never preferred', async () => {
  const m = await loadModule()
  // same seat (engine×runner×effort), same role, two administrations
  const oldPass = entry({ default_id: 'p', role: 'implementer', status: 'qualified', date: '2026-01-01' })
  const newFail = entry({ default_id: 'f', role: 'implementer', status: 'failed', date: '2026-03-01' })
  const rows = m.buildQualificationMatrix([oldPass, newFail])
  assert.equal(rows.length, 1)
  assert.equal(rows[0].cells.implementer.state, 'failed', 'newer failure wins over older pass')
  assert.equal(rows[0].cells.implementer.entry.default_id, 'f')
  assert.equal(rows[0].cells.implementer.attempts, 2)

  // reverse: a newer pass replaces an older failure (either feed order)
  const oldFail = entry({ default_id: 'f2', role: 'reviewer', status: 'failed', date: '2026-01-01' })
  const newPass = entry({ default_id: 'p2', role: 'reviewer', status: 'qualified', date: '2026-03-01' })
  const rows2 = m.buildQualificationMatrix([oldFail, newPass])
  assert.equal(rows2[0].cells.reviewer.state, 'qualified', 'newer pass wins over older failure')
  assert.equal(rows2[0].cells.reviewer.entry.default_id, 'p2')
  const rows2b = m.buildQualificationMatrix([newPass, oldFail])
  assert.equal(rows2b[0].cells.reviewer.state, 'qualified', 'newer pass wins regardless of feed order')

  // same date: later entry in feed order wins, regardless of status
  const older = entry({ default_id: 'older', role: 'owner', status: 'qualified', date: '2026-02-01' })
  const later = entry({ default_id: 'later', role: 'owner', status: 'failed', date: '2026-02-01' })
  const rows3 = m.buildQualificationMatrix([older, later])
  assert.equal(rows3[0].cells.owner.state, 'failed', 'same date → later feed entry wins')
  const rows4 = m.buildQualificationMatrix([later, older])
  assert.equal(rows4[0].cells.owner.state, 'qualified', 'same date → later feed entry wins (reversed input)')
})

test('untested roles are `untested`, not `failed`, and carry no entry', async () => {
  const m = await loadModule()
  const rows = m.buildQualificationMatrix([
    entry({ role: 'implementer', status: 'qualified' }),
    entry({ role: 'reviewer', status: 'failed' }),
  ])
  assert.equal(rows.length, 1)
  const row = rows[0]
  assert.equal(row.cells.implementer.state, 'qualified')
  assert.equal(row.cells.reviewer.state, 'failed')
  for (const role of ['owner', 'verification_author', 'consult', 'discuss']) {
    assert.equal(row.cells[role].state, 'untested', `${role} must be untested`)
    assert.equal(row.cells[role].entry, null)
    assert.equal(row.cells[role].attempts, 0)
  }
  assert.equal(row.tested, 2)
  assert.equal(row.passed, 1)
  assert.equal(row.failed, 1)
})

test('sortRows: passed mode — more qualified first, then fewer failed, then engine name', async () => {
  const m = await loadModule()
  const rows = [
    // 3 passed, 1 failed
    m.buildQualificationMatrix([
      entry({ role: 'implementer', status: 'qualified' }),
      entry({ role: 'reviewer', status: 'qualified' }),
      entry({ role: 'owner', status: 'qualified' }),
      entry({ role: 'consult', status: 'failed' }),
    ])[0],
    // 5 passed, 0 failed
    m.buildQualificationMatrix(ROLES.slice(0, 5).map((role, i) =>
      entry({ default_id: `five-${i}`, role, status: 'qualified' })))[0],
    // 3 passed, 2 failed
    m.buildQualificationMatrix([
      entry({ role: 'implementer', status: 'qualified' }),
      entry({ role: 'reviewer', status: 'qualified' }),
      entry({ role: 'owner', status: 'qualified' }),
      entry({ role: 'consult', status: 'failed' }),
      entry({ role: 'discuss', status: 'failed' }),
    ])[0],
  ]
  // give distinct engines so the engine tiebreak is observable
  rows[0].engine = 'zeta'
  rows[1].engine = 'alpha'
  rows[2].engine = 'beta'

  const sorted = m.sortRows(rows, 'passed')
  assert.deepEqual(sorted.map((r) => r.engine), ['alpha', 'zeta', 'beta'],
    '5-passed first; among 3-passed, fewer failed (zeta) before more failed (beta)')
})

test('sortRows: role mode — qualified, then failed, then untested; score desc inside each; engine tiebreak', async () => {
  const m = await loadModule()
  const row = (engine, role, status, quality, capability) => {
    const r = m.buildQualificationMatrix([entry({ engine, role, status, quality, capability_score: capability })])[0]
    return r
  }
  const a = row('aaa', 'implementer', 'qualified', { corpus_pass: '10/20' }, 0.5) // worst score among qualified
  const b = row('bbb', 'implementer', 'qualified', { corpus_pass: '19/20' }, 0.95) // best score among qualified
  const c = row('ccc', 'implementer', 'failed', null, 0.1) // failed
  const d = row('ddd', 'implementer', 'failed', null, 0.9) // failed, higher capability
  const e = row('eee', 'reviewer', 'qualified', null, 0.7) // implementer untested

  const sorted = m.sortRows([e, c, a, d, b], 'implementer')
  assert.deepEqual(sorted.map((r) => r.engine), ['bbb', 'aaa', 'ddd', 'ccc', 'eee'],
    'qualified by score desc (bbb>aaa), then failed by score desc (ddd>ccc), then untested')
})

test('sortRows ties: equal scores fall back to engine name', async () => {
  const m = await loadModule()
  const mk = (engine, score) => m.buildQualificationMatrix([
    entry({ engine, role: 'implementer', status: 'qualified', quality: null, capability_score: score }),
  ])[0]
  const rows = [mk('zulu', 0.8), mk('alpha', 0.8), mk('mike', 0.8)]
  const sorted = m.sortRows(rows, 'implementer')
  assert.deepEqual(sorted.map((r) => r.engine), ['alpha', 'mike', 'zulu'])
})

test('scoreText: corpus_pass string wins; else capability_score as percent; else empty', async () => {
  const m = await loadModule()
  assert.equal(m.scoreText(entry({ quality: { corpus_pass: '24/24' }, capability_score: 0.98 })), '24/24')
  assert.equal(m.scoreText(entry({ quality: null, capability_score: 0.856 })), '85.6%')
  assert.equal(m.scoreText(entry({ quality: { corpus_pass: 24 }, capability_score: 0.5 })), '50.0%',
    'non-string corpus_pass falls through to capability_score')
  assert.equal(m.scoreText(entry({ quality: null, capability_score: null })), '')
  assert.equal(m.scoreText(entry({ quality: { corpus_pass: '24/24' }, capability_score: null })), '24/24')
})

test('passCountByBoardCell: one entry per board cell, total 6, most-tested row wins a shared cell', async () => {
  const m = await loadModule()
  const full = ROLES.map((role, i) => entry({ default_id: `full-${i}`, role, status: 'qualified', board_cell: 'shared' }))
  const partial = [entry({ role: 'implementer', status: 'qualified', board_cell: 'shared' })]
  const rows = [
    ...m.buildQualificationMatrix(full),
    ...m.buildQualificationMatrix(partial),
  ]
  const counts = m.passCountByBoardCell(rows)
  assert.equal(counts.shared.passed, 6)
  assert.equal(counts.shared.tested, 6)
  assert.equal(counts.shared.total, 6, 'total is the six-role width')
  // a row with no board cell never appears
  const noCell = m.buildQualificationMatrix([entry({ role: 'owner', board_cell: null })])
  assert.deepEqual(m.passCountByBoardCell(noCell), {})
})

test('real feed: glimmer-1.5 row has six tested cells; every entry lands in exactly one row', async () => {
  const m = await loadModule()
  const feed = JSON.parse(read('public/public-bundles/qualification-feed.json'))
  const rows = m.buildQualificationMatrix(feed.defaults)

  // every entry lands in exactly one row: partition check by seat identity
  const seen = new Map() // seatKey -> row
  let placed = 0
  for (const e of feed.defaults) {
    const key = `${e.seat.engine}|${e.seat.runner}|${e.seat.effort ?? ''}`
    if (!seen.has(key)) seen.set(key, 0)
    seen.set(key, seen.get(key) + 1)
    placed += 1
  }
  assert.equal(placed, feed.defaults.length)
  assert.equal(rows.length, seen.size, 'one row per distinct seat, no row split or merged')
  const perRow = rows.map((r) => {
    const key = `${r.engine}|${r.runner}|${r.effort ?? ''}`
    return seen.get(key)
  })
  assert.equal(perRow.reduce((a, b) => a + b, 0), feed.defaults.length, 'entries partition across rows')

  // glimmer-1.5: six tested cells, all qualified
  const glimmer = rows.find((r) => r.engine === 'glimmer-1.5')
  assert.ok(glimmer, 'glimmer-1.5 row exists')
  assert.equal(glimmer.tested, 6, 'glimmer-1.5 has six tested cells')
  assert.equal(glimmer.passed, 6)
  assert.equal(glimmer.failed, 0)
  for (const role of ROLES) {
    assert.equal(glimmer.cells[role].state, 'qualified', `glimmer-1.5 ${role} qualified`)
    assert.equal(glimmer.cells[role].attempts, 1)
  }
  assert.equal(glimmer.boardCell, 'glimmer-1.5-gw')
})