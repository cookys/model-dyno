import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

import { canonicalMachineKey, sameMachine } from '../src/lib/machineMatch.ts'
import { projectScorecardRowsFromPublicBundle } from '../src/lib/publicBundle.ts'
import {
  benchBoardForMachine,
  benchBoards,
  benchOnlyBoardsFor,
  machineExplorerBoards,
} from '../src/lib/speedFrontier.ts'

const root = new URL('..', import.meta.url).pathname

test('sameMachine: matches OS variants of the same hardware without conflating distinct GPUs', () => {
  // Same physical box across OS suffixes / legacy hostnames
  assert.equal(
    sameMachine(
      'RTX Pro 6000 Blackwell #1 + RTX Pro 6000 Blackwell #2',
      'RTX Pro 6000 Blackwell #1 + RTX Pro 6000 Blackwell #2 -linux',
    ),
    true,
  )
  assert.equal(
    sameMachine(
      'RTX Pro 6000 Blackwell #1 + RTX Pro 6000 Blackwell #2',
      'RTX Pro 6000 Blackwell #1 + RTX Pro 6000 Blackwell #2 -windows',
    ),
    true,
  )
  assert.equal(
    sameMachine(
      '1×Radeon 8060S (gfx1151, RDNA 3.5)',
      '1×Radeon 8060S (gfx1151, RDNA 3.5) -cachyos',
    ),
    true,
  )
  assert.equal(
    sameMachine(
      '1×Radeon 780M (gfx1103, RDNA 3)',
      '1×Radeon 780M (gfx1103, RDNA 3) -linux',
    ),
    true,
  )
  assert.equal(sameMachine('cookys-cuda', 'cookys-cuda-linux'), true)

  // Distinct hardware sharing generic tokens (`1`, `rtx`, `apple`, `blackwell`, `tesla`)
  assert.equal(sameMachine('1×RTX A5000', '1×RTX 4090 (Ada, sm_89)'), false)
  assert.equal(
    sameMachine('1×RTX A5000', 'RTX Pro 6000 Blackwell #1 + RTX Pro 6000 Blackwell #2 -linux'),
    false,
  )
  assert.equal(
    sameMachine('1×Apple M4 Pro GPU (16-core, Metal 4)', '1×Apple M4 Max GPU (32-core, Metal 4)'),
    false,
  )
  assert.equal(
    sameMachine('1×NVIDIA GB10 (Grace Blackwell)', '4×RTX PRO 6000 Blackwell Max-Q (sm_120)'),
    false,
  )
  assert.equal(
    sameMachine(
      '4×RTX PRO 6000 Blackwell Max-Q (sm_120)',
      'RTX Pro 6000 Blackwell #1 + RTX Pro 6000 Blackwell #2',
    ),
    false,
  )
  assert.equal(
    sameMachine(
      '4×Tesla V100-SXM2-32GB (Volta, sm_70)',
      '8×Tesla V100-SXM2-32GB (Volta, sm_70)',
    ),
    false,
  )
  assert.equal(canonicalMachineKey(''), '')
  assert.equal(sameMachine('', ''), false)
})

test('published snapshot: benchOnlyBoards keeps 1×RTX A5000 and all 58 Qwen4 speed_records remain reachable', () => {
  const snap = JSON.parse(
    readFileSync(join(root, 'public/public-bundles/dashboard-snapshot.json'), 'utf8'),
  )
  const curExam = snap.feed.exam_versions.find((e) => e.current)?.version
  const cells = snap.bundles
    .flatMap((item) =>
      projectScorecardRowsFromPublicBundle(item.bundle, item.entry, {
        currentExam: curExam,
        nExam: snap.feed.n_exam,
      }),
    )
    .filter((c) => c.canonical_version === curExam)

  const localBoards = machineExplorerBoards(cells, snap.speed_records, snap.model_registry)
    .filter((b) => !b.isCloud)
  const localMachines = localBoards.map((b) => b.machine)
  const boards = benchBoards(snap.speed_records)

  // Previously collapsed to [] because generic tokens (`1`, `rtx`) cross-matched everything.
  const benchOnly = benchOnlyBoardsFor(boards, localMachines)
  assert.ok(benchOnly.length >= 1, 'benchOnlyBoards must not collapse to empty')
  const a5000 = benchOnly.find((b) => b.profile === '1×RTX A5000')
  assert.ok(a5000, '1×RTX A5000 must appear in benchOnlyBoards')
  const a5000Qwen4 = a5000.rows.filter((r) => (r.model_alias || '').toLowerCase().includes('qwen4'))
  assert.equal(a5000Qwen4.length, 30, '1×RTX A5000 exposes all 30 Qwen4 tg128 rows')

  // RTX Pro 6000 merges its -linux and -windows bench boards and keeps all 28 Qwen4 rows.
  const pro6000 = benchBoardForMachine(
    boards,
    'RTX Pro 6000 Blackwell #1 + RTX Pro 6000 Blackwell #2',
  )
  assert.ok(pro6000, 'RTX Pro 6000 active bench board must exist')
  const pro6000Qwen4 = pro6000.rows.filter((r) =>
    (r.model_alias || '').toLowerCase().includes('qwen4'),
  )
  assert.equal(pro6000Qwen4.length, 28, 'RTX Pro 6000 exposes all 28 Qwen4 tg128 rows')
  assert.equal(a5000Qwen4.length + pro6000Qwen4.length, 58, 'all 58 Qwen4 speed_records are visible')

  // Machines with no tg128 records must NOT steal another card's bench board.
  assert.equal(benchBoardForMachine(boards, '4×Tesla V100-SXM2-32GB (Volta, sm_70)'), null)
  assert.equal(benchBoardForMachine(boards, '4×RTX PRO 6000 Blackwell Max-Q (sm_120)'), null)
})

test('published snapshot: all 28 real qwen4 profiles on the RTX Pro 6000 box match the machine table; the partial exam surfaces in the 未考完 section', () => {
  const snap = JSON.parse(
    readFileSync(join(root, 'public/public-bundles/dashboard-snapshot.json'), 'utf8'),
  )
  const machineTable = snap.machines.flatMap((m) => [m.profile, ...(m.aliases ?? [])])

  // (1) Every real qwen4 speed-record profile string on that box must resolve
  // to a machine-table row (profile or alias). The 2026-12-10 exact-match
  // rewrite (a63beba18) must never drop the RTX Pro 6000 pair.
  const pro6000Qwen4Records = snap.speed_records.filter(
    (r) =>
      (r.model_alias || '').toLowerCase().includes('qwen4') &&
      (r.profile || '').toLowerCase().includes('rtx pro 6000'),
  )
  assert.equal(pro6000Qwen4Records.length, 28, '28 real qwen4 tg128 rows on the RTX Pro 6000 box')
  const pro6000Profiles = [...new Set(pro6000Qwen4Records.map((r) => r.profile))]
  for (const profile of pro6000Profiles) {
    assert.equal(
      machineTable.some((m) => sameMachine(m, profile)),
      true,
      `machine table must match real profile string: ${profile}`,
    )
  }

  // (2) The qwen4 exam on that box is partial (26/34, usage records
  // incomplete) — the cell projects no agentic tok/s, so it must surface in
  // the board's 未考完 section instead of vanishing from the machine page.
  const curExam = snap.feed.exam_versions.find((e) => e.current)?.version
  const cells = snap.bundles
    .flatMap((item) =>
      projectScorecardRowsFromPublicBundle(item.bundle, item.entry, {
        currentExam: curExam,
        nExam: snap.feed.n_exam,
      }),
    )
    .filter((c) => c.canonical_version === curExam)

  const explorerBoards = machineExplorerBoards(cells, snap.speed_records, snap.model_registry)
  const pro6000Boards = explorerBoards.filter(
    (b) => !b.isCloud && pro6000Profiles.some((p) => sameMachine(b.machine, p)),
  )
  assert.ok(pro6000Boards.length >= 1, 'RTX Pro 6000 explorer board must exist')
  const qwen4Incomplete = pro6000Boards
    .flatMap((b) => b.incompleteGroups)
    .filter((g) => g.canonical.includes('qwen4'))
  assert.ok(qwen4Incomplete.length >= 1, 'qwen4 must appear in the 未考完 (incomplete) section')
  const qwen4Row = qwen4Incomplete.flatMap((g) => g.rows)[0]
  assert.equal(qwen4Row.nGraded, 26, 'qwen4 partial exam graded count')
  assert.equal(qwen4Row.nExam, 34, 'qwen4 graded count shown against the current 34-task exam')
  assert.equal(qwen4Row.examPartial, true)

  // No regression: every ranked run on those boards still carries a real agentic number.
  for (const b of pro6000Boards) {
    for (const g of b.groups) {
      for (const r of g.runs) assert.notEqual(r.agentic, null)
    }
  }
})
