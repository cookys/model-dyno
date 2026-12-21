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

const v12 = (exam) => (exam === PREV ? 'aaaaaaaaaaaa' : 'bbbbbbbbbbbb')
test('speed projection: one row per cell, newest exam wins; older only when alone', async () => {
  const { dedupeCellsAcrossExams, examFreeCellKey } = await importTsModule('src/lib/examSelect.ts')
  const row = (exam, model, extra = {}) => ({ canonical_version: exam, model, profile: `r-x-${v12(exam)}`, machine: 'm', tags: { draft: 'none' }, ...extra })
  const cells = [
    row(PREV, 'both', { tok: 'old' }),
    row(CUR, 'both', { tok: 'new' }), // same cell in two exams -> the newer
    row(PREV, 'old-only', { tok: 'old' }), // only the older exam has it -> older used
    row(CUR, 'new-only', { tok: 'new' }),
    row(CUR, 'both', { tok: 'new', tags: { draft: 'mtp' } }), // different cell (tags differ)
  ]
  const out = dedupeCellsAcrossExams(cells, versions, (c) => c.canonical_version, examFreeCellKey)
  const by = (m, d) => out.filter((c) => c.model === m && c.tags.draft === d)
  assert.equal(by('both', 'none').length, 1)
  assert.equal(by('both', 'none')[0].tok, 'new')
  assert.equal(by('old-only', 'none').length, 1)
  assert.equal(by('old-only', 'none')[0].canonical_version, PREV)
  assert.equal(by('new-only', 'none').length, 1)
  assert.equal(by('both', 'mtp').length, 1)
  // same tags, different readable profile prefix = different cells (not merged by the hash strip)
  const twins = dedupeCellsAcrossExams(
    [row(CUR, 'twin', { profile: 'r-thinking-on-bbbbbbbbbbbb' }), row(CUR, 'twin', { profile: 'r-thinkon-v2-bbbbbbbbbbbb' })],
    versions, (c) => c.canonical_version, examFreeCellKey)
  assert.equal(twins.length, 2)
  assert.equal(out.length, 4)
  // input order must not matter: newest still wins when the newer row comes first
  const rev = dedupeCellsAcrossExams([...cells].reverse(), versions, (c) => c.canonical_version, examFreeCellKey)
  assert.equal(rev.find((c) => c.model === 'both' && c.tags.draft === 'none').tok, 'new')
})
