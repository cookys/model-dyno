// Fleet 01MACYWNQFKSQF4YG63WX8VSR2: a bundle entry whose `machine` label was
// corrected afterwards also carries `bench_machine` — the RAW host text the
// bench records (speed_records[].profile) were collected under. The corrected
// label groups the fleet (and must keep doing so); the bench join and every
// bench-side lookup must use `bench_machine`, or the bench column goes blank on
// corrected rows.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

import { sameMachine } from '../src/lib/machineMatch.ts'
import {
  benchBoardForMachine,
  benchBoards,
  benchOnlyBoardsFor,
  benchVsRealRows,
  machineExplorerBoards,
} from '../src/lib/speedFrontier.ts'

const root = new URL('..', import.meta.url).pathname
const toyBundleDir = join(root, 'fixtures', 'public-bundles', 'toy-v3')

function toyBundle() {
  return {
    manifest: JSON.parse(readFileSync(join(toyBundleDir, 'manifest.json'), 'utf8')),
    benches: JSON.parse(readFileSync(join(toyBundleDir, 'benches.json'), 'utf8')),
    subjects: JSON.parse(readFileSync(join(toyBundleDir, 'subjects.json'), 'utf8')),
    runs: JSON.parse(readFileSync(join(toyBundleDir, 'runs.json'), 'utf8')),
    scores: JSON.parse(readFileSync(join(toyBundleDir, 'scores.json'), 'utf8')),
  }
}

const toyEntry = { id: 'toy-bench', base_url: './public-bundles/toy-v3/', current: true, label: 'dummy' }

/** Corrected fleet label vs the host text bench records use. */
const CELL_MACHINE = '1×RTX PRO 6000 Blackwell'
const BENCH_MACHINE = 'RTX Pro 6000 Blackwell #1 + RTX Pro 6000 Blackwell #2'
const RECORD_PROFILE = `${BENCH_MACHINE} -linux`
const ALIAS = 'cuda-inkling2-mini-nospec'

const REGISTRY = [
  { alias: ALIAS, family: null, hf_repo: null, license: null, quant: null, weights_gb: null, params_total_b: null, params_active_b: null, context_max: null },
]

const RECORD = { profile: RECORD_PROFILE, model_alias: ALIAS, tg128_tps: 100, pp512_tps: 900, engine: 'vllm' }

function cell(overrides = {}) {
  return {
    model: 'cuda-inkling2-mini',
    cell: `results-${ALIAS}-local`,
    display: 'cuda-inkling2-mini',
    profile: 'cookys-cuda-linux',
    machine: CELL_MACHINE,
    identity: { access: 'local', canonical_model: 'cuda-inkling2-mini' },
    comparable: true,
    n_graded: 34,
    n_passed: 30,
    canonical_version: '34t-test',
    agentic_tok_s: 50,
    ...overrides,
  }
}

const benchRecords = [RECORD]

test('a corrected machine label still joins the bench record through bench_machine', () => {
  // Sanity: the corrected label alone does NOT match the bench host text.
  assert.equal(sameMachine(RECORD_PROFILE, CELL_MACHINE), false, 'precondition: labels differ')

  const withBenchMachine = machineExplorerBoards(
    [cell({ bench_machine: BENCH_MACHINE })],
    benchRecords,
    REGISTRY,
  )
  assert.equal(withBenchMachine.length, 1)
  const row = withBenchMachine[0].groups[0].runs[0]
  assert.equal(row.benchTg128, 100, 'bench tg128 joins via bench_machine')
  assert.equal(row.benchPp512, 900)
  assert.equal(row.ratio, 0.5)

  const real = benchVsRealRows([cell({ bench_machine: BENCH_MACHINE })], benchRecords, REGISTRY)
  assert.equal(real.length, 1, 'bench-vs-real joins through bench_machine')
  assert.equal(real[0].tg128, 100)
})

test('without bench_machine the behaviour is unchanged', () => {
  const boards = machineExplorerBoards([cell()], benchRecords, REGISTRY)
  assert.equal(boards.length, 1)
  // Grouping keeps the corrected fleet label, never the bench host text.
  assert.equal(boards[0].machine, CELL_MACHINE)
  const row = boards[0].groups[0].runs[0]
  assert.equal(row.benchTg128, null, 'no bench_machine → no join, as before')
  assert.equal(row.ratio, null)
  assert.equal(benchVsRealRows([cell()], benchRecords, REGISTRY).length, 0)
})

test('the matched machine is not listed as bench-only', () => {
  const boards = benchBoards(benchRecords)
  const localMachines = machineExplorerBoards([cell()], benchRecords, REGISTRY)
    .filter((b) => !b.isCloud)
    .map((b) => b.machine)

  // The corrected label matches the bench host text through bench_machine.
  const benchOnly = benchOnlyBoardsFor(boards, localMachines, [BENCH_MACHINE])
  assert.deepEqual(benchOnly, [], 'a machine WITH exam runs must not show as bench-only')

  // Without the cells' bench_machine values the old behaviour stands.
  assert.equal(benchOnlyBoardsFor(boards, localMachines).length, 1)
})

test('the per-machine bench board resolves through bench_machine for a corrected label', () => {
  const boards = benchBoards(benchRecords)
  // The corrected label is DIFFERENT hardware from the bench host text — this is
  // the whole reason bench_machine exists — so it must not steal the board.
  assert.equal(benchBoardForMachine(boards, CELL_MACHINE), null)
  // Passing the cell's bench_machine finds the machine's own grid.
  const board = benchBoardForMachine(boards, CELL_MACHINE, BENCH_MACHINE)
  assert.ok(board, 'board resolved via bench_machine')
  assert.equal(board.rows.length, 1, 'the corrected label gets its own grid, not the pair box grid')
  assert.equal(board.rows[0].tg128_tps, 100)
  // A machine with no bench rows at all stays null (no cross-card theft).
  assert.equal(benchBoardForMachine(boards, '4×Tesla V100-SXM2-32GB (Volta, sm_70)'), null)
})

test('bench_machine reaches every projection that carries serving_backfilled', async () => {
  const { parsePublicBundle, projectScorecardRowsFromPublicBundle, projectSharedCellsFromScorecardRows, projectCompIndexFromScorecardRows } =
    await import('../src/lib/publicBundle.ts')

  const rows = projectScorecardRowsFromPublicBundle(parsePublicBundle(toyBundle()), {
    machine: CELL_MACHINE,
    bench_machine: BENCH_MACHINE,
    serving_backfilled: true,
  })
  assert.equal(rows.length, 1)
  assert.equal(rows[0].machine, CELL_MACHINE)
  assert.equal(rows[0].bench_machine, BENCH_MACHINE)
  assert.equal(rows[0].serving_backfilled, true)

  const shared = projectSharedCellsFromScorecardRows(rows)
  assert.equal(shared[0].bench_machine, BENCH_MACHINE)
  const comp = projectCompIndexFromScorecardRows(rows, null)
  assert.equal(comp.cells[0].bench_machine, BENCH_MACHINE)
})

test('the feed-entry normalizer carries bench_machine through', async () => {
  const { loadPublicBundleDashboardFeed } = await import('../src/lib/publicBundle.ts')

  const entry = { ...toyEntry, machine: CELL_MACHINE, bench_machine: BENCH_MACHINE, serving_backfilled: true }
  const snapshot = {
    schema_version: 'dashboard_public_bundle_snapshot.v1',
    feed: {
      current_exam: entry.id,
      current_exam_label: 'Toy Bench',
      current_exam_n_tasks: 1,
      n_canon: 1,
      comparable_min: 1,
      version_aware: true,
      bundles: [entry],
    },
    task_domains: { hello: 'toy-domain' },
    bundles: [{ entry, bundle: toyBundle() }],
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
    assert.equal(projection.cells[0].bench_machine, BENCH_MACHINE)
    assert.equal(projection.sharedCells[0].bench_machine, BENCH_MACHINE)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('V1Speed passes the cells\' bench_machine values to the bench-only filter', () => {
  const src = readFileSync(join(new URL('..', import.meta.url).pathname, 'src/views/v1/V1Speed.vue'), 'utf8')
  assert.match(src, /bench_machine/, 'the speed page knows about bench_machine')
})

// ---------------------------------------------------------------------------
// Physical-host grouping: `machine` names the hardware the serving process
// really used, so one host carries several labels. Grouping must key on the
// host, and every row must still say which label it was.
// ---------------------------------------------------------------------------

const hostCell = (machine, overrides = {}) =>
  cell({ cell: `results-${ALIAS}-${machine}`, machine, ...overrides })

test('one physical host with three hardware labels is ONE board with three rows', () => {
  const boards = machineExplorerBoards(
    [
      hostCell('1×X', { bench_machine: BENCH_MACHINE }),
      hostCell('1×X (2 replicas)', { bench_machine: BENCH_MACHINE }),
      hostCell('2×X', { bench_machine: BENCH_MACHINE }),
    ],
    benchRecords,
    REGISTRY,
  )
  assert.equal(boards.length, 1, 'three labels of one host must not split into three boards')
  assert.equal(boards[0].totalRuns, 3)
  assert.equal(boards[0].groups.length, 1)
  // Each row keeps its OWN hardware text — that is what distinguishes the runs.
  assert.deepEqual(
    boards[0].groups[0].runs.map((r) => r.cell.machine).sort(),
    ['1×X', '1×X (2 replicas)', '2×X'],
  )
})

test('an incomplete cell on the same host joins that host board', () => {
  const boards = machineExplorerBoards(
    [
      hostCell('1×X', { bench_machine: BENCH_MACHINE }),
      hostCell('1×X (2 replicas)', {
        bench_machine: BENCH_MACHINE,
        // Corrected label, partial exam → no rankable agentic number.
        comparable: false,
        n_graded: 26,
        agentic_tok_s: null,
      }),
    ],
    benchRecords,
    REGISTRY,
  )
  assert.equal(boards.length, 1, 'the incomplete cell must land on the same host board')
  assert.equal(boards[0].totalRuns, 1)
  assert.equal(boards[0].totalIncomplete, 1)
  assert.equal(boards[0].incompleteGroups.flatMap((g) => g.rows).length, 1)
})

test('two different hosts stay two boards', () => {
  const boards = machineExplorerBoards(
    [
      hostCell('1×X', { bench_machine: 'RTX Pro 6000 Blackwell #1 + RTX Pro 6000 Blackwell #2' }),
      hostCell('1×Y', { bench_machine: '1×Apple M4 Max GPU (32-core, Metal 4)' }),
    ],
    benchRecords,
    REGISTRY,
  )
  assert.equal(boards.length, 2)
  assert.deepEqual(
    boards.map((b) => b.totalRuns).sort(),
    [1, 1],
  )
})

test('a cell without bench_machine groups by machine and joins the host board when sameMachine matches', () => {
  const OS_VARIANT = 'RTX Pro 6000 Blackwell #1 + RTX Pro 6000 Blackwell #2 -linux'
  const boards = machineExplorerBoards(
    [
      // No bench_machine at all: `machine` is the only host text it has.
      hostCell(OS_VARIANT),
      hostCell(BENCH_MACHINE, { bench_machine: BENCH_MACHINE }),
    ],
    benchRecords,
    REGISTRY,
  )
  assert.equal(
    sameMachine(OS_VARIANT, BENCH_MACHINE),
    true,
    'precondition: the OS variant and the host text are the same machine',
  )
  assert.equal(boards.length, 1, 'an OS-variant label must not split off its own board')
  assert.equal(boards[0].totalRuns, 2)
})