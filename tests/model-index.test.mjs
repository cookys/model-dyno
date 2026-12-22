import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

import { compareRows, sharedTaskIds } from '../src/lib/modelCompare.ts'
import {
  NO_FILTER, bestOf, buildModelIndex, buildPlot, findModel, leadersByPass, representativeRow, selectRows, sortRows, weightsSource,
} from '../src/lib/modelIndex.ts'
import {
  DEFAULT_STATE, listLines, parseState, pickedFor, rowOfPicked, stateToQuery, togglePicked, visibleColumns,
} from '../src/lib/pageState.ts'
import { loadPublicBundleDashboardFeed } from '../src/lib/publicBundle.ts'
import { examSpeeds, loadTests, shortTests, withoutExamSpeed } from '../src/lib/speed.ts'

const root = new URL('..', import.meta.url).pathname

// ---------------------------------------------------------------------------
// A small made-up feed
// ---------------------------------------------------------------------------

const TASKS = Array.from({ length: 34 }, (_, i) => `task-${i}`)
const OTHER_TASKS = TASKS.map((t) => `other-${t}`)
const META = {
  current_exam: 'exam-3',
  exam_versions: [
    { version: 'exam-1', label: 'v1.0', n_tasks: 34 },
    { version: 'exam-2', label: 'v1.1', n_tasks: 34 },
    { version: 'exam-3', label: 'v1.2', n_tasks: 34, current: true },
  ],
}

/** One graded run. `solved` of `graded` tasks pass; the first ones do. */
function run(model, solved, { graded = 34, exam = 'exam-3', local = false, tasks = TASKS, ...rest } = {}) {
  return {
    model,
    cell: `${model}-${exam}-${solved}-${graded}-${rest.scored_at ?? ''}`,
    identity: { canonical_model: model, access: local ? 'local' : 'cloud' },
    tags: { placement: local ? 'local' : 'remote' },
    canonical_version: exam,
    n_passed: solved,
    n_graded: graded,
    n_exam: 34,
    comparable: graded >= 31,
    scored_at: '2026-10-01T00:00:00Z',
    task_verdicts: Object.fromEntries(tasks.slice(0, graded).map((t, i) => [t, i < solved ? 'PASS' : 'FAIL'])),
    ...rest,
  }
}
const indexOf = (...cells) => buildModelIndex({
  cells, meta: META, registry: [], machines: [], runConfigs: [], taskDomains: {}, qualification: null, generatedAt: null,
})
const rowsOf = (index, filter = {}) => sortRows(selectRows(index, { ...NO_FILTER, ...filter }), DEFAULT_STATE.sort)
const rowFor = (index, id) => representativeRow(index.byId.get(id))

// ---------------------------------------------------------------------------

test('one record per model, however many runs, efforts and exam versions it has', () => {
  const index = indexOf(
    run('alpha-1', 30), run('alpha-1', 28, { exam: 'exam-2' }), run('alpha-1', 20, { graded: 22 }),
    run('beta-2', 25),
  )
  assert.deepEqual(index.models.map((m) => m.id), ['alpha-1', 'beta-2'])
  assert.equal(rowsOf(index).length, 2)
})

test('a partial run never stands for a model that has a full one, and never ranks', () => {
  const index = indexOf(run('alpha-1', 20, { graded: 20 }), run('alpha-1', 24), run('beta-2', 9, { graded: 9 }))
  const alpha = rowFor(index, 'alpha-1')
  assert.equal(alpha.result.passed, 24)
  assert.equal(alpha.standing, 'ranked')

  const beta = rowFor(index, 'beta-2')
  assert.equal(beta.standing, 'partial')
  assert.equal(beta.result.rate, 1)
  assert.deepEqual(rowsOf(index).map((r) => r.model.id), ['alpha-1', 'beta-2'], 'a perfect partial run stays below')
  assert.equal(leadersByPass(rowsOf(index)).top.model.id, 'alpha-1')
  assert.deepEqual(buildPlot(rowsOf(index), 'pass', 'pass').notPlotted.map((n) => n.row.model.id), ['beta-2'])
  assert.deepEqual(selectRows(index, { ...NO_FILTER, minPass: 60 }).map((r) => r.model.id), ['alpha-1'])
})

test('the current exam comes first, an older version of the same tasks second, other tasks last', () => {
  const index = indexOf(
    run('alpha-1', 28), run('alpha-1', 33, { exam: 'exam-2' }), run('alpha-1', 34, { exam: 'exam-1', tasks: OTHER_TASKS }),
    run('beta-2', 31, { exam: 'exam-2' }), run('beta-2', 34, { exam: 'exam-1', tasks: OTHER_TASKS }),
    run('gamma-3', 34, { exam: 'exam-1', tasks: OTHER_TASKS }),
  )
  assert.deepEqual(index.exams.map((e) => [e.version, e.relation]), [['exam-3', 'current'], ['exam-2', 'sameTasks'], ['exam-1', 'other']])
  assert.equal(rowFor(index, 'alpha-1').result.exam.label, 'v1.2')
  assert.equal(rowFor(index, 'alpha-1').result.passed, 28)
  assert.equal(rowFor(index, 'beta-2').result.exam.label, 'v1.1')
  assert.equal(rowFor(index, 'gamma-3').standing, 'otherExam')
  assert.equal(rowsOf(index).at(-1).model.id, 'gamma-3', 'a perfect score on other tasks is not placed among these')
})

test('a missing value stays missing: no zero, no win, last in either sort direction', () => {
  const index = indexOf(
    run('alpha-1', 30, { usd_per_solved: 0.4, solved_per_hour: 20 }), run('beta-2', 30), run('gamma-3', 30, { usd_per_solved: 0.2 }),
  )
  const beta = rowFor(index, 'beta-2')
  for (const m of ['solved', 'toks', 'cost', 'tokens', 'weights', 'released']) assert.equal(beta.readings[m].value, null, m)
  for (const dir of ['asc', 'desc']) {
    assert.equal(sortRows(selectRows(index, NO_FILTER), { key: 'cost', dir }).at(-1).model.id, 'beta-2', dir)
  }
  const cost = compareRows(['alpha-1', 'beta-2', 'gamma-3'].map((id) => rowFor(index, id)), {}).rows.find((r) => r.id === 'cost')
  assert.deepEqual(cost.cells.map((c) => c.mark), [null, null, 'best'])
  assert.deepEqual(buildPlot(rowsOf(index), 'cost', 'pass').notPlotted.map((n) => [n.row.model.id, n.missing]), [['beta-2', ['cost']]])
})

test('the interval fits the counts beside it, not the feed interval that left errors out', () => {
  const index = indexOf(run('alpha-1', 27, { graded: 33, headline_ci: [0.74, 0.97] }))
  const { lo, hi } = rowFor(index, 'alpha-1').result
  assert.ok(Math.abs(lo - 0.656) < 0.005, `lo ${lo}`)
  assert.ok(Math.abs(hi - 0.914) < 0.005, `hi ${hi}`)
})

test('a gap inside the interval is a tie, a larger one is not', () => {
  const index = indexOf(run('alpha-1', 33), run('beta-2', 30), run('gamma-3', 12))
  const { top, tied } = leadersByPass(rowsOf(index))
  assert.equal(top.model.id, 'alpha-1')
  assert.deepEqual(tied.map((r) => r.model.id), ['beta-2'])

  const columns = ['alpha-1', 'beta-2', 'gamma-3'].map((id) => rowFor(index, id))
  const pass = (rows) => compareRows(rows, {}).rows.find((r) => r.id === 'pass')
  assert.deepEqual(pass(columns).cells.map((c) => c.mark), ['tie', 'tie', null])
  assert.equal(pass(columns.slice(0, 2)).differs, false, 'an all-tie row is not a difference')
  assert.deepEqual(bestOf([{ id: 'a', value: 100 }, { id: 'b', value: 95 }, { id: 'c', value: 80 }], 'high'), ['a', 'b'])
})

test('results are compared on the tasks they share; without any, nobody wins', () => {
  const index = indexOf(
    run('alpha-1', 30), run('beta-2', 29, { graded: 31 }), run('gamma-3', 34, { exam: 'exam-1', tasks: OTHER_TASKS }),
  )
  const [alpha, beta, gamma] = ['alpha-1', 'beta-2', 'gamma-3'].map((id) => rowFor(index, id))
  assert.equal(sharedTaskIds([alpha.result, beta.result]).length, 31)
  assert.deepEqual(compareRows([alpha, beta], {}).sharedSolved, [30, 29])

  const apart = compareRows([alpha, gamma], {})
  assert.equal(apart.sharedTasks, 0)
  assert.deepEqual(apart.rows.find((r) => r.id === 'pass').cells.map((c) => c.mark), [null, null])
  assert.deepEqual(apart.warnings[0], { type: 'noSharedTasks', columns: [1] })
})

test('a result whose log could not be checked says so in a comparison; without the field nothing is said', () => {
  const warned = (...cells) => {
    const index = indexOf(...cells)
    return compareRows([...index.byId.keys()].map((id) => rowFor(index, id)), {}).warnings.filter((w) => w.type === 'unchecked')
  }
  assert.deepEqual(warned(run('alpha-1', 30), run('beta-2', 29)), [])
  assert.deepEqual(warned(run('alpha-1', 30, { answer_copy_check: 'checked' }), run('beta-2', 29, { answer_copy_check: 'not_checked' })),
    [{ type: 'unchecked', columns: [1] }])
})

test('a release date is read when the feed has one, and its column then appears', () => {
  const without = indexOf(run('alpha-1', 30))
  assert.equal(without.byId.get('alpha-1').released, null)
  assert.ok(!visibleColumns(DEFAULT_STATE, without).includes('released'))

  const index = indexOf(run('alpha-1', 30, { model_released: '2026-05' }), run('beta-2', 30))
  assert.equal(index.byId.get('alpha-1').released, '2026-05')
  assert.ok(visibleColumns(DEFAULT_STATE, index).includes('released'))
  assert.deepEqual(selectRows(index, { ...NO_FILTER, releasedSince: '2026-01' }).map((r) => r.model.id), ['alpha-1'])
})

test('local and cloud speeds get separate trade-off lines', () => {
  const index = indexOf(run('alpha-1', 30, { solved_per_hour: 90 }), run('beta-2', 28, { solved_per_hour: 9, local: true }))
  const { frontiers } = buildPlot(rowsOf(index), 'solved', 'pass')
  assert.deepEqual(frontiers.map((f) => [f.place, f.points.map((p) => p.row.model.id)]), [['cloud', ['alpha-1']], ['local', ['beta-2']]])
})

test('exam speeds stand under the machine that served the model, full runs first', () => {
  const at = (machine, solved_per_hour) => ({ local: true, machine, solved_per_hour })
  const index = indexOf(
    run('alpha-1', 30, at('1×Card A', 20)), run('alpha-1', 28, { ...at('1×Card A', 60), tags: { placement: 'local', quant: 'Q4' } }),
    run('alpha-1', 29, at('2×Card B', 40)),
    run('beta-2', 5, { ...at('1×Card A', 90), graded: 6 }),
    run('gamma-3', 30, { local: true, machine: '1×Card A' }),
    run('delta-4', 30, { solved_per_hour: 70, machine: '1×Card A', operator: 'Some API' }),
  )
  const lines = (place) => examSpeeds(index, place).map((m) => [m.setup.machine, m.rows.map((r) => [r.model.id, r.readings.solved.value])])
  assert.deepEqual(lines('local'), [['1× Card A', [['alpha-1', 20], ['beta-2', 90]]], ['2× Card B', [['alpha-1', 40]]]])
  assert.deepEqual(lines('cloud'), [[null, [['delta-4', 70]]]], 'the machine of a cloud run is the test client, not the server')
  assert.equal(withoutExamSpeed(index, 'local').length, 1, 'a model without a speed is named, not dropped')
})

// ---------------------------------------------------------------------------
// The address
// ---------------------------------------------------------------------------

test('the address reproduces every part of the view, and the default view needs none', () => {
  assert.deepEqual(stateToQuery(DEFAULT_STATE), {})
  assert.deepEqual(parseState({}), DEFAULT_STATE)
  const state = {
    lang: 'zh', place: 'local', fitGb: 48, open: true, minPass: 80, roles: ['implementer', 'reviewer'],
    releasedSince: '2026-01', testedSince: '2026-08', q: 'qwen 27b', x: 'cost', y: 'toks', sort: { key: 'cost', dir: 'asc' },
    cols: ['pass', 'toks', 'weights'], sel: [{ id: 'alpha-1', code: null }, null, { id: 'beta-2', code: 'abc12' }],
    openRow: 'alpha-1', view: 'chart', diff: true,
  }
  assert.deepEqual(parseState(stateToQuery(state)), state)
  assert.deepEqual(parseState(stateToQuery({ ...DEFAULT_STATE, cols: [] })).cols, [])
})

test('nonsense in the address falls back to the default', () => {
  const state = parseState({ on: 'moon', fit: '-3', min: '900', roles: 'pilot', tested: '2026-13', x: 'charm', sort: '-luck', view: 'cube', lang: 'xx' })
  assert.deepEqual(state, DEFAULT_STATE)
  assert.equal(parseState({ sel: 'a,b,c,d,e,f,g' }).sel.length, 5)
})

test('a selected model keeps its slot, and so its letter and colour', () => {
  const pick = (id) => ({ id, code: null })
  const three = [pick('a'), pick('b'), pick('c')]
  assert.deepEqual(togglePicked(three, pick('b')), [pick('a'), null, pick('c')])
  assert.deepEqual(togglePicked([pick('a'), null, pick('c')], pick('d')), [pick('a'), pick('d'), pick('c')])
  const five = ['a', 'b', 'c', 'd', 'e'].map(pick)
  assert.deepEqual(togglePicked(five, pick('f')), five)
})

// ---------------------------------------------------------------------------
// The published feed
// ---------------------------------------------------------------------------

globalThis.fetch = async (url) => {
  const body = readFileSync(join(root, 'public', String(url)), 'utf8')
  return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), text: async () => body, json: async () => JSON.parse(body) }
}

test('the model an old address means is found by its checkpoint name, never a relative of it', () => {
  const index = indexOf(run('alpha-1', 30), run('alpha-1-mini', 20), run('beta-2', 25))
  const found = (raw) => findModel(index, raw)?.id ?? null
  assert.equal(found('alpha-1'), 'alpha-1')
  assert.equal(found('Alpha-1-NVFP4'), 'alpha-1')
  assert.equal(found('alpha-1-mini-Q4_K_M'), 'alpha-1-mini')
  assert.equal(found('alpha-10'), null)
  assert.equal(found('alpha-1-abliterated'), null, 'changed weights are another model')
})

test('the published feed: every result is kept, every number is the feed number', async () => {
  const feed = await loadPublicBundleDashboardFeed()
  const index = buildModelIndex({
    cells: feed.cells, meta: feed.meta, registry: feed.modelRegistry, machines: feed.machines, runConfigs: feed.runConfigs,
    taskDomains: feed.taskDomains, qualification: null, generatedAt: null,
  })
  const results = index.models.flatMap((m) => m.setups.flatMap((s) => s.results))
  assert.equal(results.length, feed.cells.filter((c) => c.canonical_version && c.n_passed != null && c.n_graded > 0).length)
  assert.equal(index.byId.size, index.models.length)
  assert.equal(new Set(index.models.map((m) => m.name)).size, index.models.length, 'two records under one name')

  const codes = index.models.flatMap((m) => m.setups.map((s) => `${m.id}~${s.code}`))
  assert.equal(new Set(codes).size, codes.length, 'a link must name one setup')

  for (const row of selectRows(index, NO_FILTER)) {
    const { result, setup, readings } = row
    const cell = feed.cells.find((c) => c === result.cell)
    assert.ok(cell, row.model.id)
    assert.ok(Math.abs(readings.pass.value - cell.headline) < 1e-3, `${row.model.id} pass rate`)
    assert.ok(result.lo <= result.rate && result.rate <= result.hi, `${row.model.id} interval`)
    if (row.standing === 'ranked') {
      assert.equal(cell.comparable, true)
      assert.notEqual(result.exam.relation, 'other')
      assert.ok(!setup.results.some((r) => r.rankable && r.exam.relation === 'current') || result.exam.relation === 'current')
    }
    for (const [measure, field] of [['solved', 'solved_per_hour'], ['cost', 'usd_per_solved'], ['toks', 'agentic_tok_s']]) {
      const { value, from } = readings[measure]
      if (value === null) { assert.ok(cell[field] == null, `${row.model.id} ${field} was dropped`); continue }
      const source = from === null ? cell : setup.results.find((r) => r.exam.label === from && r.cell.scored_at === cell.scored_at).cell
      assert.equal(value, source[field], `${row.model.id} ${field}`)
    }
    assert.equal(rowOfPicked(index, pickedFor(row.model, setup)).setup, setup)
    const weights = weightsSource(row.model, setup)
    if (weights) assert.equal(weights.own, weights.repo === setup.weights.repo, `${row.model.id} shows the weights of another setup as its own`)
  }

  const lines = listLines(sortRows(selectRows(index, NO_FILTER), DEFAULT_STATE.sort), null)
  assert.equal(lines.filter((l) => l.kind === 'model').length, index.models.length)
  assert.ok(lines.filter((l) => l.kind === 'split').length <= 1)

  // Once a loader fault emptied the ranking while the page still looked complete.
  assert.ok(lines.filter((l) => l.kind === 'model' && l.row.standing === 'ranked').length >= 50, 'the ranking lost its models')

  // A model that is missing on the speed page looks as if it had never been measured.
  for (const place of ['local', 'cloud']) {
    const listed = examSpeeds(index, place).flatMap((m) => m.rows)
    const expected = index.models.filter((m) => m.places.includes(place)).length
    assert.equal(new Set(listed.map((r) => r.model.id)).size + withoutExamSpeed(index, place).length, expected, `${place} models on the speed page`)
  }
  // The speed page is empty when these blocks are not read.
  const load = loadTests(feed.concurrencyRecords, index, feed.machines)
  const short = shortTests(feed.records, index, feed.machines)
  assert.ok(load.length >= 2 && load.every((m) => m.rows.length))
  assert.ok(short.length >= 2 && short.every((m) => m.rows.length))
  assert.equal(new Set(load.map((m) => `${m.name} ${m.os}`)).size, load.length, 'one machine under two headings')
})
