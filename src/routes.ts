/** The pages, and where every older address leads. */
import type { RouteLocation, RouteLocationRaw, RouteRecordRaw } from 'vue-router'

type Redirect = (r: RouteLocation) => RouteLocationRaw

const fill = (path: string, { params }: RouteLocation) => path.replace(':id', encodeURIComponent(String(params.id ?? '')))
/** An old address opens the page that took over its content, in the language it was opened in. */
const to = (path: string, at?: string): Redirect => (r) => {
  const keep = Object.fromEntries(Object.entries(r.query).filter(([k]) => k === 'lang' || k === 'sel'))
  return { path: fill(path, r), query: { ...keep, ...(at ? { at } : {}) } }
}
/** The boards could be narrowed to one model or one maker; that choice is kept. */
const board = (view: Record<string, string> = {}): Redirect => (r) => {
  const one = (k: string) => [r.query[k]].flat().find((v) => v?.trim())?.trim()
  const lang = r.query.lang ? { lang: r.query.lang } : {}
  const model = one('model')
  if (model) return { path: `/model/${encodeURIComponent(model)}`, query: lang }
  const maker = one('publisher')
  return { path: '/', query: { ...lang, ...view, ...(maker ? { q: maker } : {}) } }
}
/** The preview had the same pages and the same state in its addresses. */
const from = (path: string): Redirect => (r) => ({ path: fill(path, r), query: r.query })
const moved = (paths: string[], redirect: Redirect): RouteRecordRaw[] => paths.map((path) => ({ path, redirect }))

export const routes: RouteRecordRaw[] = [
  { path: '/', component: () => import('@/views/Explore.vue') },
  { path: '/compare', component: () => import('@/views/Compare.vue') },
  { path: '/model/:id', component: () => import('@/views/Model.vue'), props: true },
  { path: '/roles', component: () => import('@/views/Roles.vue') },
  { path: '/findings', component: () => import('@/views/Findings.vue') },
  { path: '/speed', component: () => import('@/views/Speed.vue') },
  { path: '/method', component: () => import('@/views/Method.vue') },

  // The preview of this design.
  ...moved(['/next'], from('/')),
  ...moved(['/next/compare'], from('/compare')),
  ...moved(['/next/model/:id'], from('/model/:id')),
  ...moved(['/next/method'], from('/method')),

  // The two designs before it.
  ...moved(['/v1/model/:id'], to('/model/:id')),
  ...moved(['/v1/licences', '/v1/qualification', '/swe/licences'], to('/roles')),
  ...moved(['/v1/mods', '/v1/battleground', '/battleground'], to('/findings')),
  ...moved(['/v1/speed', '/speed/heatmap', '/speed/leaderboard', '/speed/contributors'], to('/speed')),
  // These two boards showed speed on the coding tasks, which is a column of the model list now.
  ...moved(['/speed/efficiency'], board({ sort: '-solved' })),
  ...moved(['/speed/cloud'], board({ on: 'cloud', sort: '-solved' })),
  ...moved(['/v1/exam', '/swe/exam-history'], to('/method', 'versions')),
  ...moved(['/swe/by-domain'], to('/method', 'tasks')),
  ...moved(['/v1/method'], to('/method')),
  ...moved(['/v1', '/v1/rank', '/v1/leaderboard', '/v1/hardware', '/hardware', '/owner/:id'], to('/')),
  ...moved(['/swe', '/swe/:board', '/:rest(.*)*'], board()),
]
