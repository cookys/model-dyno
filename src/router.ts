import { nextTick, watch } from 'vue'
import { createRouter, createWebHashHistory } from 'vue-router'
import { routes } from './routes'
import { loading } from './lib/store'

/** There is nothing to scroll to until the measurements are drawn. */
async function drawn() {
  if (loading.value) await new Promise<void>((ok) => { const stop = watch(loading, () => { stop(); ok() }) })
  await nextTick()
}

export const router = createRouter({
  history: createWebHashHistory(),
  routes,
  async scrollBehavior(to, from, saved) {
    if (saved) {
      await drawn()
      return saved
    }
    const { at } = to.query
    if (typeof at === 'string' && (at !== from.query.at || to.path !== from.path)) {
      // `at` names a section of the page: an old address can point into the page that took it over.
      await drawn()
      document.getElementById(at)?.scrollIntoView()
      return false
    }
    return to.path === from.path ? false : { top: 0 }
  },
})

// Back leads to the earlier page with its own filters. The picked models and the language
// belong to the reader, not to a page: they stay as they are now.
let back = false
router.options.history.listen((_to, _from, { type }) => { back = type === 'pop' })
router.afterEach((to, from) => {
  const { sel, lang } = from.query
  if (back && to.path !== from.path && (to.query.sel !== sel || to.query.lang !== lang)) void router.replace({ query: { ...to.query, sel, lang } })
  back = false
  trail[history.state.position] = to.path
})

/** The pages by their place in the history. After a reload it is empty, and a link is only a link. */
const trail: string[] = []
/** For a link to a page the reader came through: goes back to it, so it is found as it was left. */
export function returnTo(path: string, e: MouseEvent) {
  const now = history.state.position as number
  const at = trail.lastIndexOf(path, now - 1)
  if (now < 1 || at < 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
  e.preventDefault()
  router.go(at - now)
}
