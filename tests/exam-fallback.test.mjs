/**
 * Fleet-Task 01MACGKYY58EEN4T2A5YE3H8R6: default Ranking falls back to the previous
 * complete exam when the (just rolled-over) current exam has too few rankable rows,
 * and per-exam views never count a model twice.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import ts from 'typescript'

const root = new URL('..', import.meta.url).pathname

async function importTsModule(relativePath) {
  const source = readFileSync(join(root, relativePath), 'utf8')
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
  }).outputText
  return import(`data:text/javascript;base64,${Buffer.from(output, 'utf8').toString('base64')}`)
}

const OLDER = '34t-aaaaaaaa'
const PREV = '34t-559c010f'
const CUR = '34t-875216be'
const versions = [
  { version: OLDER, current: false },
  { version: PREV, current: false },
  { version: CUR, current: true },
]
const mk = (v, n, extra = {}) =>
  Array.from({ length: n }, (_, i) => ({
    canonical_version: v, comparable: true, owed: 0, n_graded: 34, model: `m${i}`, profile: 'p', machine: 'x', ...extra,
  }))

test('(a) current 1 rankable + previous 60 -> previous', async () => {
  const { pickSelectedExam } = await importTsModule('src/lib/examSelect.ts')
  const cells = [...mk(PREV, 60), ...mk(CUR, 1)]
  assert.equal(pickSelectedExam(null, versions, CUR, cells), PREV)
})

test('(b) current 60 rankable -> current', async () => {
  const { pickSelectedExam } = await importTsModule('src/lib/examSelect.ts')
  assert.equal(pickSelectedExam(null, versions, CUR, [...mk(PREV, 60), ...mk(CUR, 60)]), CUR)
})

test('(c) previous incomplete (49) walks to older 60', async () => {
  const { pickSelectedExam } = await importTsModule('src/lib/examSelect.ts')
  const cells = [...mk(OLDER, 60), ...mk(PREV, 49), ...mk(CUR, 1)]
  assert.equal(pickSelectedExam(null, versions, CUR, cells), OLDER)
})

test('(d) owed>0 comparable cells are not rankable (today\'s flip)', async () => {
  const { pickSelectedExam, rankableCount } = await importTsModule('src/lib/examSelect.ts')
  const cells = [...mk(PREV, 60), ...mk(CUR, 23, { owed: 2 }), ...mk(CUR, 1).map((c) => ({ ...c, model: 'solo' }))]
  assert.equal(rankableCount(CUR, cells), 1)
  assert.equal(pickSelectedExam(null, versions, CUR, cells), PREV)
})

test('(e) explicit ?exam= wins', async () => {
  const { pickSelectedExam } = await importTsModule('src/lib/examSelect.ts')
  assert.equal(pickSelectedExam(CUR, versions, CUR, [...mk(PREV, 60), ...mk(CUR, 1)]), CUR)
})

test('(f) exam-filtered views give each model exactly one cell', async () => {
  const { pickSelectedExam } = await importTsModule('src/lib/examSelect.ts')
  const cells = [...mk(PREV, 60), ...mk(CUR, 60)] // same 60 models carried into both exams
  const selected = pickSelectedExam(null, versions, CUR, cells)
  const byExam = cells.filter((c) => c.canonical_version === selected) // what sweCellsByExam does
  const perModel = new Map()
  for (const c of byExam) perModel.set(c.model, (perModel.get(c.model) || 0) + 1)
  assert.equal(perModel.size, 60)
  assert.ok([...perModel.values()].every((n) => n === 1))
  // Guard the consumers: ModelDetail / OwnerDetail / App must read the exam-filtered list.
  for (const f of ['src/views/ModelDetail.vue', 'src/views/OwnerDetail.vue', 'src/App.vue']) {
    const src = readFileSync(join(root, f), 'utf8')
    assert.ok(!/scorecardSweCells/.test(src), `${f} still reads unfiltered scorecardSweCells`)
    assert.ok(/sweCellsByExam/.test(src), `${f} must read sweCellsByExam`)
  }
})
