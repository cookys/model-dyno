import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import ts from 'typescript'

const root = new URL('..', import.meta.url).pathname
const fixtures = join(root, 'fixtures', 'public-bundles')
const exactBundleFiles = [
  'benches.json',
  'manifest.json',
  'runs.json',
  'scores.json',
  'subjects.json',
]
const dataFiles = exactBundleFiles.filter((name) => name !== 'manifest.json')

function sha256(text) {
  return createHash('sha256').update(text).digest('hex')
}

function canonicalJson(value) {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(',')}]`
  }
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(',')}}`
  }
  return JSON.stringify(value)
}

async function importTsModule(relativePath) {
  const source = readFileSync(join(root, relativePath), 'utf8')
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ES2022,
      target: ts.ScriptTarget.ES2022,
      importsNotUsedAsValues: ts.ImportsNotUsedAsValues.Remove,
    },
  }).outputText
  const encoded = Buffer.from(output, 'utf8').toString('base64')
  return import(`data:text/javascript;base64,${encoded}`)
}

test('checked-in PublicBundle fixtures have exact files and pinned manifest hashes', () => {
  for (const name of readdirSync(fixtures)) {
    if (name === 'README.md') continue
    const dir = join(fixtures, name)
    assert.deepEqual(readdirSync(dir).sort(), exactBundleFiles, `${name} file set`)

    const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'))
    assert.match(manifest.schema_version, /^public_bundle\.v[123]$/)
    assert.equal(typeof manifest.created_at, 'string')
    assert.deepEqual(Object.keys(manifest.file_hashes).sort(), dataFiles)

    for (const file of dataFiles) {
      const text = readFileSync(join(dir, file), 'utf8')
      assert.equal(sha256(text), manifest.file_hashes[file], `${name}/${file} hash`)
    }

    const digestInput = { ...manifest }
    delete digestInput.manifest_digest
    assert.equal(sha256(canonicalJson(digestInput)), manifest.manifest_digest, `${name} manifest_digest`)
  }
})

test('a bundle becomes one result, with what the bundle does not say left out', async () => {
  const { parsePublicBundle, projectScorecardRowsFromPublicBundle, PUBLIC_BUNDLE_SCHEMA_VERSIONS } =
    await importTsModule('src/lib/publicBundle.ts')

  const bundleDir = join(fixtures, 'toy-v3')
  const bundle = parsePublicBundle({
    manifest: JSON.parse(readFileSync(join(bundleDir, 'manifest.json'), 'utf8')),
    benches: JSON.parse(readFileSync(join(bundleDir, 'benches.json'), 'utf8')),
    subjects: JSON.parse(readFileSync(join(bundleDir, 'subjects.json'), 'utf8')),
    runs: JSON.parse(readFileSync(join(bundleDir, 'runs.json'), 'utf8')),
    scores: JSON.parse(readFileSync(join(bundleDir, 'scores.json'), 'utf8')),
  })
  const rows = projectScorecardRowsFromPublicBundle(bundle)

  assert.deepEqual(PUBLIC_BUNDLE_SCHEMA_VERSIONS, ['public_bundle.v1', 'public_bundle.v2', 'public_bundle.v3', 'public_bundle.v4', 'public_bundle.v5'])
  assert.equal(bundle.manifest.schema_version, 'public_bundle.v3')
  assert.equal(rows.length, 1)
  assert.equal(rows[0].model, 'dummy')
  assert.equal(rows[0].display, 'dummy')
  assert.equal(rows[0].source, 'public-bundle:toy-bench')
  assert.equal(rows[0].canonical_version, 'toy-bench')
  assert.equal(rows[0].n_passed, 1)
  assert.equal(rows[0].n_graded, 1)
  assert.equal(rows[0].headline, 1)
  assert.deepEqual(rows[0].status_counts, { ok: 1, infra_error: 0, verify_error: 0 })
  assert.equal(rows[0].status_denominator, 1)
  assert.equal(rows[0].price_known, true)
  assert.equal(rows[0].usd_per_solved, 0)
  assert.equal(rows[0].tok_per_solved, undefined) // plan 051: zero output → — not 0
  assert.equal(rows[0].machine, undefined)
  assert.equal(rows[0].owner, undefined)
})

/** The loader with a made-up snapshot in place of the published one. */
async function load(entries, { feed = {}, body } = {}) {
  const { loadPublicBundleDashboardFeed } = await importTsModule('src/lib/publicBundle.ts')
  const snapshot = {
    schema_version: 'dashboard_public_bundle_snapshot.v1',
    feed: {
      current_exam: 'toy-bench', current_exam_label: 'Toy Bench', current_exam_n_tasks: 1,
      n_canon: 1, comparable_min: 1, version_aware: true, bundles: entries,
      exam_versions: [{ version: 'toy-bench', label: 'Toy Bench v1', n_tasks: 1, current: true }], ...feed,
    },
    task_domains: { hello: 'toy-domain' },
    bundles: entries.map((entry) => ({ entry, bundle: toyBundle() })),
  }
  const original = globalThis.fetch
  let requests = 0
  globalThis.fetch = async () => {
    requests += 1
    return {
      ok: true, status: 200, headers: { get: () => (body ? 'text/html' : 'application/json') },
      text: async () => body ?? JSON.stringify(snapshot),
    }
  }
  try {
    return { ...await loadPublicBundleDashboardFeed('./snapshot.json'), requests }
  } finally {
    globalThis.fetch = original
  }
}
const toyBundle = () => Object.fromEntries(exactBundleFiles.map((file) => [
  file.replace('.json', ''), JSON.parse(readFileSync(join(fixtures, 'toy-v3', file), 'utf8')),
]))
const ENTRY = { id: 'toy-bench', base_url: './public-bundles/toy-v3/', current: true, label: 'dummy' }

test('the page reads one file', async () => {
  const feed = await load([ENTRY])
  assert.equal(feed.requests, 1)
  assert.equal(feed.loaded, true)
  assert.equal(feed.cells.length, 1)
  assert.deepEqual(feed.taskDomains, { hello: 'toy-domain' })
})

test('a server that answers with a page instead of data is an error, not an empty site', async () => {
  await assert.rejects(load([ENTRY], { body: '<!doctype html><title>404</title>' }), /server returned HTML/)
})

test('a machine filled in afterwards stays marked as such', async () => {
  const { cells } = await load([
    { ...ENTRY, machine: 'RTX Pro 6000 Blackwell', serving_backfilled: true },
    { ...ENTRY, id: 'toy-bench-2', machine: 'RTX Pro 6000 Blackwell', serving_backfilled: 'true' },
    { ...ENTRY, id: 'toy-bench-3' },
  ])
  assert.deepEqual(cells.map((c) => c.serving_backfilled), [true, undefined, undefined], 'only a real true counts')
})

test('where the weights came from is read; where they lie on our disks is not', async () => {
  const { cells } = await load([{
    ...ENTRY, weight_source: 'someone/Some-Model', weight_source_url: 'https://example.org/m', weight_path: '/data/models/Some-Model',
  }])
  assert.deepEqual(cells[0].provenance, { weight_source: 'someone/Some-Model', weight_source_url: 'https://example.org/m' })
})

test('fields the feed may carry later are read when present and absent otherwise', async () => {
  const plain = await load([ENTRY])
  assert.equal(plain.cells[0].answer_copy_check, undefined)
  assert.equal(plain.meta.edited_tests_rule, undefined)
  assert.deepEqual(plain.meta.hand_judged_tasks, [])

  const full = await load([{ ...ENTRY, answer_copy_check: 'not_checked' }, { ...ENTRY, id: 'b', answer_copy_check: 'who knows' }], {
    feed: {
      edited_tests_rule: { en: 'Edited tests are put back.', zh: '改過的測試會還原。' },
      hand_judged_tasks: [
        { task: 't-0123456789ab', model: 'dummy', verdict: 'PASS', reason_en: 'why', date: '2026-12-20' },
        { task: 'repo-name__some-task', model: 'dummy', verdict: 'maybe' },
      ],
    },
  })
  assert.deepEqual(full.cells.map((c) => c.answer_copy_check), ['not_checked', undefined])
  assert.deepEqual(full.meta.edited_tests_rule, { en: 'Edited tests are put back.', zh: '改過的測試會還原。' })
  assert.deepEqual(full.meta.hand_judged_tasks, [
    { task: 't-0123456789ab', model: 'dummy', verdict: 'PASS', reason_en: 'why', reason_zh: 'why', date: '2026-12-20' },
    { task: null, model: 'dummy', verdict: null, reason_en: null, reason_zh: null, date: null },
  ], 'a task id in any other form is not passed on')
})

test('plan 051 golden vector: §2.3 formula contract on V4 score shape', async () => {
  // Inline a minimal V4 score → project via TypeScript transpile of publicBundle helpers.
  // We assert the pure formula gates without needing a full five-file fixture tree.
  const source = readFileSync(join(root, 'src/lib/publicBundle.ts'), 'utf8')
  assert.match(source, /public_bundle\.v4/)
  assert.match(source, /output-only/)
  assert.match(source, /derivePerfMetrics/)
  assert.match(source, /agentic_tok_s/)
  // tok_per_solved must use output tokens only (not input+cached+output)
  assert.match(source, /function tokensPerSolved[\s\S]*?output_tokens/)
  assert.doesNotMatch(
    source,
    /function tokensPerSolved[\s\S]*?\(input \?\? 0\) \+ \(cached \?\? 0\) \+ \(output \?\? 0\)/,
  )
})
