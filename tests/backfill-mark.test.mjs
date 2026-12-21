// Fleet 01MACYWNQFKSQF4YG63WX8VSR2: the feed marks a bundle entry with
// `serving_backfilled: true` when its `machine` value was filled in afterwards
// from evidence, not recorded during the run. The mark must reach the projected
// cell (V1Speed renders a 補登 chip from it) and must NOT disturb the run's
// chips or machine grouping.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import ts from 'typescript'

const root = new URL('..', import.meta.url).pathname
const fixtures = join(root, 'fixtures', 'public-bundles', 'toy-v3')

async function importTsModule(relativePath) {
  const source = readFileSync(join(root, relativePath), 'utf8')
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
  }).outputText
  return import(`data:text/javascript;base64,${Buffer.from(output, 'utf8').toString('base64')}`)
}

function toyBundle() {
  return {
    manifest: JSON.parse(readFileSync(join(fixtures, 'manifest.json'), 'utf8')),
    benches: JSON.parse(readFileSync(join(fixtures, 'benches.json'), 'utf8')),
    subjects: JSON.parse(readFileSync(join(fixtures, 'subjects.json'), 'utf8')),
    runs: JSON.parse(readFileSync(join(fixtures, 'runs.json'), 'utf8')),
    scores: JSON.parse(readFileSync(join(fixtures, 'scores.json'), 'utf8')),
  }
}

test('serving_backfilled: true survives onto the projected cell; absent or non-boolean does not', async () => {
  const { parsePublicBundle, projectScorecardRowsFromPublicBundle } =
    await importTsModule('src/lib/publicBundle.ts')

  const withFlag = projectScorecardRowsFromPublicBundle(parsePublicBundle(toyBundle()), {
    machine: 'RTX Pro 6000 Blackwell',
    serving_backfilled: true,
  })
  assert.equal(withFlag.length, 1)
  assert.equal(withFlag[0].serving_backfilled, true)

  const withoutFlag = projectScorecardRowsFromPublicBundle(parsePublicBundle(toyBundle()), {
    machine: 'RTX Pro 6000 Blackwell',
  })
  assert.equal(withoutFlag[0].serving_backfilled, undefined)

  const stringFlag = projectScorecardRowsFromPublicBundle(parsePublicBundle(toyBundle()), {
    machine: 'RTX Pro 6000 Blackwell',
    serving_backfilled: 'true',
  })
  assert.equal(stringFlag[0].serving_backfilled, undefined)
})

test('serving_backfilled survives the feed-entry normalizer and reaches the loader', async () => {
  const { loadPublicBundleDashboardFeed } = await importTsModule('src/lib/publicBundle.ts')

  const entry = {
    id: 'toy-bench',
    base_url: './public-bundles/toy-v3/',
    current: true,
    label: 'dummy',
    machine: 'RTX Pro 6000 Blackwell',
    serving_backfilled: true,
  }
  const stringEntry = { ...entry, id: 'toy-bench-2', serving_backfilled: 'true' }
  const snapshot = {
    schema_version: 'dashboard_public_bundle_snapshot.v1',
    feed: {
      current_exam: 'toy-bench',
      current_exam_label: 'Toy Bench',
      current_exam_n_tasks: 1,
      n_canon: 1,
      comparable_min: 1,
      version_aware: true,
      bundles: [entry, stringEntry],
    },
    task_domains: { hello: 'toy-domain' },
    bundles: [
      { entry, bundle: toyBundle() },
      { entry: stringEntry, bundle: toyBundle() },
    ],
  }

  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    headers: { get: (k) => (k === 'content-type' ? 'application/json' : null) },
    text: async () => JSON.stringify(snapshot),
    json: async () => snapshot,
  })
  try {
    const projection = await loadPublicBundleDashboardFeed('./snapshot.json')
    const backfilled = projection.cells.filter((c) => c.serving_backfilled === true)
    assert.equal(backfilled.length, 1)
    assert.equal(backfilled[0].machine, 'RTX Pro 6000 Blackwell')
    assert.equal(projection.cells.filter((c) => c.serving_backfilled !== undefined).length, 1)
    // The shared projection carries the mark too, next to machine.
    const shared = projection.sharedCells.filter((c) => c.serving_backfilled === true)
    assert.equal(shared.length, 1)
  } finally {
    globalThis.fetch = originalFetch
  }
})

import { machineExplorerBoards } from '../src/lib/speedFrontier.ts'

test('the mark changes neither the run chips nor the machine grouping', () => {
  const base = {
    model: 'dummy',
    cell: 'dummy__model-dyno-eval-dummy__local-process__deterministic-toy__recommended_stack',
    display: 'dummy',
    owner: 'team',
    profile: 'cookys-gentoo',
    machine: 'RTX Pro 6000 Blackwell',
    harness: 'model-dyno-eval-dummy',
    access_label: 'local',
    comparable: true,
    n_graded: 34,
    n_passed: 30,
    canonical_version: '34t-4885e69a',
    n_canon: 34,
    n_exam: 34,
    headline: 0.88,
    integrity: 'ok',
    status_counts: { ok: 34 },
    status_denominator: 34,
    agentic_tok_s: 12.5,
    sec_per_solved: 100,
    tok_per_solved: 800,
    identity: { access: 'local', canonical_model: 'dummy' },
    tags: { engine: 'sglang', quant: 'fp8' },
  }
  const flagged = { ...base, serving_backfilled: true }

  const boardsPlain = machineExplorerBoards([base], [], [])
  const boardsFlagged = machineExplorerBoards([flagged], [], [])

  assert.equal(boardsFlagged.length, 1)
  assert.equal(boardsFlagged[0].machine, 'RTX Pro 6000 Blackwell')
  assert.equal(boardsFlagged[0].groups.length, 1)
  const row = boardsFlagged[0].groups[0].runs[0]
  assert.equal(row.cell.serving_backfilled, true)
  assert.deepEqual(row.chips, ['fp8', 'SGLang'])
  assert.equal(row.pairCount, 0)
  // Same grouping shape as the unflagged twin.
  assert.equal(boardsPlain.length, boardsFlagged.length)
  assert.deepEqual(
    boardsPlain[0].groups[0].runs.map((r) => r.canonical),
    boardsFlagged[0].groups[0].runs.map((r) => r.canonical),
  )
})

test('V1Speed renders the 補登 chip from the cell, not from r.chips', () => {
  const src = readFileSync(join(root, 'src/views/v1/V1Speed.vue'), 'utf8')
  assert.match(src, /r\.cell\.serving_backfilled/, 'the chip reads the cell field')
  assert.match(src, /補登/, 'zh label present')
  assert.match(src, /backfilled/, 'en label present')
  // The mark must stay out of the chips array (chips feed A/B pairing and grouping).
  const frontier = readFileSync(join(root, 'src/lib/speedFrontier.ts'), 'utf8')
  assert.ok(!frontier.includes('serving_backfilled'), 'speedFrontier does not fold the mark into chips')
})