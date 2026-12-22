// Runs of one model that differ in a single setting: how a setting is read from a run, and
// which runs may be set against each other.
import test from 'node:test'
import assert from 'node:assert/strict'

import { axesFromCellSlug, cellAxesOf, slugCoreOfCell } from '../src/lib/cellAxes.ts'
import { matchedPairsForModel } from '../src/lib/matchedPairs.ts'
import { isRankableCell, registryModelForCell, variantReceiptsForModel } from '../src/lib/receipts.ts'

const REGISTRY = [
  {
    alias: 'Qwen3.8-27B-Q4_K_M',
    family: 'qwen3.8', hf_repo: 'ggml-org/Qwen3.8-27B-GGUF', license: 'apache-2.0',
    quant: 'Q4_K_M', weights_gb: 17.7, params_total_b: 27, params_active_b: 27, context_max: 262144,
  },
  {
    alias: 'Qwen3.8-27B-NVFP4',
    family: 'qwen3.8', hf_repo: 'RadixArk/Qwen3.8-27B-NVFP4', license: 'apache-2.0',
    quant: 'NVFP4', weights_gb: 20.4, params_total_b: 27, params_active_b: 27, context_max: 262144,
  },
  {
    alias: 'Huihui-Qwen3.8-27B-abliterated-Q4_K.gguf',
    family: 'qwen3.8', hf_repo: 'huihui-ai/Huihui-Qwen3.8-27B-abliterated-GGUF', license: 'apache-2.0',
    quant: 'Q4_K', weights_gb: 16.81, params_total_b: 27, params_active_b: 27, context_max: 262144,
  },
  {
    alias: 'Qwen3.8-27B-DSpark',
    family: 'qwen3.8', hf_repo: 'RadixArk/Qwen3.8-27B-DSpark', license: 'apache-2.0',
    quant: 'BF16', weights_gb: 2.7, params_total_b: 1.36, params_active_b: 1.36, context_max: 262144,
  },
]

const cell = (over) => ({
  model: 'qwen3.8-27b',
  identity: { access: 'local', canonical_model: 'qwen3.8-27b' },
  comparable: true,
  n_graded: 34,
  n_passed: 25,
  headline: 25 / 34,
  headline_ci: [0.57, 0.85],
  machine: 'cookys-cuda',
  scored_at: '2026-08-26T08:29:21+00:00',
  ...over,
})

const CELLS = [
  cell({
    cell: 'results-qwen3.8-27b-q4km-local-Qwen3.8-27B-Q4_K_M-9d2df85f1ff8',
    n_passed: 25, headline: 25 / 34, headline_ci: [0.57, 0.85],
  }),
  cell({
    cell: 'results-qwen3.8-27b-nvfp4-sglang-vendor-local-Qwen3.8-27B-NVFP4-1b4263bf',
    n_passed: 29, headline: 29 / 34, headline_ci: [0.69, 0.93],
    run_role: 'vendor-settings',
  }),
  cell({
    cell: 'results-qwen3.8-27b-q4km-dspark-local-Qwen3.8-27B-Q4_K_M-59e0bfc7',
    n_passed: 22, headline: 22 / 34, comparable: false, run_role: 'ab-leg',
  }),
  cell({
    model: 'opus-4.8',
    identity: { access: 'remote', canonical_model: 'opus-4.8' },
    cell: 'anthropic-opus-4.8-bc4c11beda51',
    n_passed: 30, headline: 30 / 34,
  }),
]

test('cell slug axes: engine token, spec leg, thinking, temp', () => {
  const sglang = axesFromCellSlug('qwen3.8-27b-nvfp4-sglang-thinkon-t0-local')
  assert.equal(sglang.engine, 'SGLang')
  assert.equal(sglang.engineInferred, false)
  assert.equal(sglang.thinking, 'on')
  assert.equal(sglang.tempZero, true)

  const gguf = axesFromCellSlug('qwen3.8-27b-q4km-dspark-local')
  assert.equal(gguf.engine, 'llama.cpp') // inferred from GGUF quant token
  assert.equal(gguf.engineInferred, true)
  assert.equal(gguf.spec, 'DSpark')

  const cloud = axesFromCellSlug('anthropic-opus-4.8-bc4c11beda51')
  assert.equal(cloud.engine, null)
  assert.equal(cloud.spec, null)
})

test('registry join picks longest embedded alias; cloud cells return null', () => {
  const joined = registryModelForCell(
    { cell: 'results-qwen3.8-27b-q4km-local-Qwen3.8-27B-Q4_K_M-9d2df85f1ff8', profile: '' },
    REGISTRY,
  )
  assert.equal(joined?.alias, 'Qwen3.8-27B-Q4_K_M')

  // .gguf-suffixed aliases match after normalization
  const huihui = registryModelForCell(
    { cell: 'results-bake-off-huihui-Huihui-Qwen3.8-27B-abliterated-Q4_K-abc123', profile: '' },
    REGISTRY,
  )
  assert.equal(huihui?.alias, 'Huihui-Qwen3.8-27B-abliterated-Q4_K.gguf')

  const cloud = registryModelForCell({ cell: 'anthropic-opus-4.8-bc4c11beda51', profile: '' }, REGISTRY)
  assert.equal(cloud, null)
})

test('variant receipts: A/B legs are visible but never rankable', () => {
  const receipts = variantReceiptsForModel('qwen3.8-27b', CELLS, REGISTRY)
  assert.equal(receipts.length, 3) // opus cell belongs to another canonical model

  const abLeg = receipts.find((r) => r.cell.run_role === 'ab-leg')
  assert.ok(abLeg)
  assert.equal(abLeg.rankable, false)

  const vendor = receipts.find((r) => r.cell.run_role === 'vendor-settings')
  assert.ok(vendor)
  assert.equal(vendor.rankable, true)
  assert.equal(vendor.registry?.quant, 'NVFP4')
})

test('rankable rule: candidate counts, experiment scaffolding never does', async () => {
  assert.equal(isRankableCell({ comparable: true, run_role: 'vendor-settings' }), true)
  assert.equal(isRankableCell({ comparable: true, run_role: 'candidate' }), true)
  assert.equal(isRankableCell({ comparable: true, run_role: undefined }), true)
  for (const role of ['ab-leg', 'probe', 'control', 'prequal']) {
    assert.equal(isRankableCell({ comparable: true, run_role: role }), false, role)
  }
  assert.equal(isRankableCell({ comparable: false, run_role: 'candidate' }), false)
})

test('matched pairs: same model, exactly one axis differs', async () => {
  const REG2 = [
    ...REGISTRY,
    {
      alias: 'Qwen3.8-27B-Q4_K_M-unsloth',
      family: 'qwen3.8', hf_repo: 'unsloth/Qwen3.8-27B-GGUF', license: 'apache-2.0',
      quant: 'Q4_K_M', weights_gb: 17.7, params_total_b: 27, params_active_b: 27, context_max: 262144,
    },
    {
      alias: 'sakamakismile-Qwen3.8-27B-MTP-NVFP4',
      family: 'qwen3.8', hf_repo: 'sakamakismile/Qwen3.8-27B-MTP-NVFP4', license: 'apache-2.0',
      quant: 'NVFP4', weights_gb: 20.4, params_total_b: 27, params_active_b: 27, context_max: 262144,
    },
  ]
  const cells = [
    // drafter axis on the same NVFP4+SGLang base (experiment legs ARE eligible here)
    cell({ cell: 'results-qwen3.8-27b-nvfp4-sglang-vendor-nospec-local-Qwen3.8-27B-NVFP4-aaa1', n_passed: 27, run_role: 'control' }),
    cell({ cell: 'results-qwen3.8-27b-nvfp4-sglang-vendor-dspark-local-Qwen3.8-27B-NVFP4-aaa2', n_passed: 23, run_role: 'ab-leg' }),
    cell({ cell: 'results-qwen3.8-27b-nvfp4-sglang-vendor-dflash2-local-Qwen3.8-27B-NVFP4-aaa3', n_passed: 23, run_role: 'ab-leg', agentic_tok_s: 40 }),
    // TP axis: identical to the previous cell except -tp2-
    cell({ cell: 'results-qwen3.8-27b-nvfp4-sglang-vendor-dflash2-tp2-local-Qwen3.8-27B-NVFP4-aaa4', n_passed: 23, run_role: 'ab-leg', agentic_tok_s: 60 }),
    // publisher axis: same Q4_K_M quant, ggml-org vs unsloth
    cell({ cell: 'results-qwen3.8-27b-q4km-local-Qwen3.8-27B-Q4_K_M-bbb1', n_passed: 25 }),
    cell({ cell: 'results-qwen3.8-27b-q4km-unsloth-local-Qwen3.8-27B-Q4_K_M-unsloth-bbb2', n_passed: 22 }),
    // thinking stated on ONE side only (∅ vs on) — must NOT pair
    cell({ cell: 'results-qwen3.8-27b-q4km-thinkon-local-Qwen3.8-27B-Q4_K_M-bbb3', n_passed: 24 }),
    // different denominator — must NOT pair with anything
    cell({ cell: 'results-qwen3.8-27b-q4km-unsloth-local-Qwen3.8-27B-Q4_K_M-unsloth-bbb9', n_passed: 30, n_graded: 50, headline: 0.6 }),
    // alias contains MTP/NVFP4 tokens but the RUN is explicitly nospec
    cell({ cell: 'results-qwen3.8-27b-nvfp4-sksmile-vendor-nospec-local-sakamakismile-Qwen3.8-27B-MTP-NVFP4-ccc1', n_passed: 21 }),
  ]
  const rs = variantReceiptsForModel('qwen3.8-27b', cells, REG2)

  // slug-core fix: axis tokens in the ALIAS never leak into the run condition
  const sksmile = rs.find((r) => r.cell.cell.includes('sksmile'))
  assert.equal(sksmile.axes.spec, 'none') // NOT 'MTP' despite -MTP- in the alias
  // …and the alias-prefix collision is cut at the LAST occurrence
  const dspark = rs.find((r) => r.cell.cell.includes('-dspark-'))
  assert.equal(dspark.axes.engine, 'SGLang')
  assert.equal(dspark.axes.spec, 'DSpark')
  assert.ok(slugCoreOfCell(dspark.cell, dspark.registry).includes('sglang'))

  const pairs = matchedPairsForModel(rs)

  const drafter = pairs.filter((p) => p.axis === 'drafter')
  assert.equal(drafter.length, 3) // none↔DSpark, none↔DFlash2, DSpark↔DFlash2

  const tp = pairs.filter((p) => p.axis === 'tp')
  assert.equal(tp.length, 1)
  assert.deepEqual([tp[0].aValue, tp[0].bValue].sort(), ['1', '2'])
  assert.equal(tp[0].withinNoise, true)
  assert.ok(Math.abs(tp[0].speedRatio - 40 / 60) < 1e-9)

  const publisher = pairs.filter((p) => p.axis === 'publisher')
  assert.equal(publisher.length, 1)
  assert.equal(publisher[0].aValue, 'ggml-org') // higher-scoring side first
  assert.equal(publisher[0].deltaPassed, 3)

  // ∅ (unstated) is never treated as a condition value
  assert.equal(pairs.filter((p) => p.axis === 'thinking').length, 0)
  // different n_graded never pairs
  assert.ok(pairs.every((p) => p.a.cell.n_graded === p.b.cell.n_graded))
  assert.equal(pairs.length, 5)
})

test('slug axes: tp / ctx / drafter-variant tokens parse from the run core', () => {
  const a = axesFromCellSlug('results-qwen38-27b-ablit-edp1096-nvfp4-dflash2-tp2-vendor-local-')
  assert.equal(a.spec, 'DFlash2')
  assert.equal(a.tp, 2)
  const b = axesFromCellSlug('results-qwen3.5-122b-a10b-mtp-udq4xl-64k-local-')
  assert.equal(b.spec, 'MTP')
  assert.equal(b.ctxK, 64)
  const c = axesFromCellSlug('results-qwen3.8-27b-nvfp4-sglang-dspark-miaai-local-')
  assert.equal(c.spec, 'DSpark-miaai')
  const d = axesFromCellSlug('results-qwen3.8-27b-nvfp4-sglang-vendor-nospec-dflash2img-local-')
  assert.equal(d.spec, 'none') // explicit nospec beats any drafter token
})

test('cellAxesOf: tags win over slug guessing; n/a means absent; slug fills gaps', async () => {

  // Tags present → engine/draft/thinking/temp come from tags, never the slug.
  const tagged = cellAxesOf(
    {
      cell: 'results-qwen3.8-27b-nvfp4-sglang-vendor-local-Qwen3.8-27B-NVFP4-1b42',
      tags: {
        engine: 'sglang', quant: 'NVFP4', draft: 'none',
        thinking: 'on', temp: '1.0', lineage: 'base', placement: 'local',
      },
    },
    REGISTRY[1],
  )
  assert.equal(tagged.fromTags, true)
  assert.equal(tagged.engine, 'SGLang')
  assert.equal(tagged.engineInferred, false)
  assert.equal(tagged.spec, 'none') // explicit draft:none, not ∅
  assert.equal(tagged.temp, '1.0')
  assert.equal(tagged.tempZero, false)
  assert.equal(tagged.thinking, 'on')
  assert.equal(tagged.quantTag, 'NVFP4')

  // variant carries TP and special flags; temp 0 sets tempZero.
  const tp2 = cellAxesOf(
    {
      cell: 'results-x-tp2-local-Qwen3.8-27B-NVFP4-9f',
      tags: { engine: 'sglang', quant: 'NVFP4', draft: 'dflash2', variant: 'tp2', temp: '0' },
    },
    REGISTRY[1],
  )
  assert.equal(tp2.tp, 2)
  assert.equal(tp2.variant, null) // tp part is not a residual variant flag
  assert.equal(tp2.spec, 'DFlash2')
  assert.equal(tp2.tempZero, true)

  const trim = cellAxesOf(
    {
      cell: 'results-x-trimfloor-local-Qwen3.8-27B-NVFP4-9e',
      tags: { engine: 'sglang', quant: 'NVFP4', draft: 'none', variant: 'trimfloor045' },
    },
    REGISTRY[1],
  )
  assert.equal(trim.variant, 'trimfloor045')

  // No tags → slug fallback still parses, GGUF registry infers llama.cpp.
  const untagged = cellAxesOf(
    { cell: 'results-qwen3.8-27b-q4km-dspark-local-Qwen3.8-27B-Q4_K_M-59e0' },
    REGISTRY[0],
  )
  assert.equal(untagged.fromTags, false)
  assert.equal(untagged.spec, 'DSpark')
  assert.equal(untagged.engine, 'llama.cpp')
  assert.equal(untagged.engineInferred, true)

  // 'n/a' tag values are absent, not conditions.
  const na = cellAxesOf(
    { cell: 'results-y-local-Qwen3.8-27B-NVFP4-11', tags: { engine: 'sglang', thinking: 'n/a', temp: 'n/a', quant: 'n/a' } },
    REGISTRY[1],
  )
  assert.equal(na.thinking, null)
  assert.equal(na.temp, null)
  assert.equal(na.quantTag, null)
})

test('matched pairs from tags: real temp values and variant flags become axes', async () => {
  const baseTags = {
    engine: 'sglang', quant: 'NVFP4', draft: 'none', thinking: 'on', temp: '1.0', placement: 'local',
  }
  const mk = (name, tags, n_passed, over = {}) =>
    cell({ cell: `results-qwen3.8-27b-nvfp4-sglang-${name}-local-Qwen3.8-27B-NVFP4-h${name}`, tags, n_passed, ...over })
  const cells = [
    mk('vendor', baseTags, 27),
    mk('t0', { ...baseTags, temp: '0' }, 29),
    mk('trimfloor', { ...baseTags, variant: 'trimfloor045' }, 24),
    // Same run condition, lineage tag differs — lineage is NOT an axis (identity,
    // not condition) so this must neither block nor create a pair by itself.
    mk('vendor', { ...baseTags, lineage: 'abliterated' }, 27),
  ]
  const rs = variantReceiptsForModel('qwen3.8-27b', cells, REGISTRY)
  const pairs = matchedPairsForModel(rs)

  const temp = pairs.filter((p) => p.axis === 'temp')
  assert.equal(temp.length, 2) // t0 vs vendor, t0 vs vendor-b
  assert.equal(temp[0].aValue, '0') // higher score (29) first
  assert.equal(temp[0].bValue, '1.0')

  const variant = pairs.filter((p) => p.axis === 'variant')
  assert.equal(variant.length, 2) // trimfloor vs vendor, trimfloor vs vendor-b
  assert.deepEqual([variant[0].aValue, variant[0].bValue].sort(), ['', 'trimfloor045'], 'no variant is an empty value; the page names it')
})
