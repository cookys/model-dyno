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
