// Every address that was ever given out has to lead somewhere useful.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { createMemoryHistory, createRouter } from 'vue-router'

import { routes } from '../src/routes.ts'

const router = createRouter({
  history: createMemoryHistory(),
  routes: routes.map((r) => (r.component ? { ...r, component: {} } : r)),
})
async function open(address) {
  await router.push(address)
  return router.currentRoute.value.fullPath
}

const MOVED = {
  // The preview of this design.
  '/next': '/',
  '/next?q=glm&sort=-solved&lang=zh': '/?q=glm&sort=-solved&lang=zh',
  '/next/compare?sel=glm-5.3,,opus-5.5': '/compare?sel=glm-5.3,,opus-5.5',
  '/next/model/qwen3.8-27b?setup=a1': '/model/qwen3.8-27b?setup=a1',
  '/next/method': '/method',
  // The design before it.
  '/v1': '/',
  '/v1/rank': '/',
  '/v1/leaderboard': '/',
  '/v1/hardware': '/',
  '/v1/speed': '/speed',
  '/v1/mods': '/findings',
  '/v1/battleground': '/findings',
  '/v1/exam': '/method?at=versions',
  '/v1/method': '/method',
  '/v1/licences': '/roles',
  '/v1/qualification': '/roles',
  '/v1/model/glm-5.3?exam=34t-875216be': '/model/glm-5.3',
  '/v1/model/Qwen3.8-27B-NVFP4': '/model/Qwen3.8-27B-NVFP4',
  // The classic site.
  '/speed/heatmap': '/speed',
  '/speed/leaderboard': '/speed',
  '/speed/contributors': '/speed',
  '/speed/efficiency': '/?sort=-solved',
  '/speed/cloud': '/?on=cloud&sort=-solved',
  '/swe': '/',
  '/swe/scorecard?exam=34t-875216be': '/',
  '/swe/shared': '/',
  '/swe/norm?publisher=xAI': '/?q=xAI',
  '/swe/comp?model=glm-5.3': '/model/glm-5.3',
  '/swe/by-domain': '/method?at=tasks',
  '/swe/exam-history': '/method?at=versions',
  '/swe/licences': '/roles',
  '/hardware': '/',
  '/battleground': '/findings',
  '/owner/someone': '/',
  '/no/such/page': '/',
}

test('old addresses lead to the page that took over', async () => {
  const wrong = []
  for (const [from, want] of Object.entries(MOVED)) {
    const got = await open(from)
    if (decodeURIComponent(got) !== want) wrong.push(`${from} -> ${got}, not ${want}`)
  }
  assert.deepEqual(wrong, [])
})

test('the language of an old address is kept', async () => {
  assert.equal(await open('/v1/licences?lang=zh'), '/roles?lang=zh')
  assert.equal(await open('/swe/comp?model=glm-5.3&lang=zh'), '/model/glm-5.3?lang=zh')
})

test('a model id with a slash or a space survives the way', async () => {
  await open('/v1/model/some%2Fmodel%20x')
  assert.equal(router.currentRoute.value.params.id, 'some/model x')
})

test('every page is a file of its own', () => {
  const source = readFileSync(new URL('../src/routes.ts', import.meta.url), 'utf8')
  const views = [...source.matchAll(/import\('@\/(views\/\w+\.vue)'\)/g)].map((m) => m[1])
  assert.equal(views.length, routes.filter((r) => r.component).length)
  for (const v of views) assert.ok(existsSync(new URL(`../src/${v}`, import.meta.url)), v)
})
