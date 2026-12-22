/**
 * The way of a phone reader, walked with real touches: filter, pick two, compare, open one, go back.
 * Counts the taps and checks what is still there afterwards.
 *
 *   node scripts/check-flow.mjs [--dist dist] [--port 19311] [--out result.json] [--shots dir --name after]
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { openChrome, serve } from './cdp.mjs'

const { values: opt } = parseArgs({ options: {
  dist: { type: 'string', default: 'dist' }, port: { type: 'string', default: '19311' }, out: { type: 'string' },
  shots: { type: 'string' }, name: { type: 'string', default: 'after' }, lang: { type: 'string', default: 'zh' },
} })
const at = (path) => `http://127.0.0.1:${opt.port}/#${path}${path.includes('?') ? '&' : '?'}lang=${opt.lang}`
const SCREEN = { width: 390, height: 664, touch: true, scale: 2 }

const server = await serve(opt.dist, Number(opt.port))
const chrome = await openChrome()
const result = {}
try {
  if (opt.shots) mkdirSync(opt.shots, { recursive: true })
  const reader = async (path) => {
    const tab = await chrome.page(SCREEN)
    await tab.open(at(path))
    let taps = 0
    let travelled = 0
    const query = () => tab.run('Object.fromEntries(new URLSearchParams(location.hash.split("?")[1]))')
    return {
      tab, query,
      path: () => tab.run('location.hash.slice(1).split("?")[0]'),
      y: () => tab.run('Math.round(scrollY)'),
      taps: () => taps,
      travelled: () => Math.round(travelled),
      /** Taps the nth match, after scrolling to it if a finger could not reach it on this screen. */
      async tap(selector, n = 0) {
        const p = await tab.run(`(() => {
          const el = [...document.querySelectorAll(${JSON.stringify(selector)})].filter((e) => e.checkVisibility())[${n}]
          if (!el) return null
          const centre = () => { const r = el.getClientRects()[0]; return { x: r.x + r.width / 2, y: r.y + r.height / 2 } }
          const free = () => { const c = centre(); const hit = document.elementFromPoint(c.x, c.y); return !!hit && (el.contains(hit) || hit.contains(el)) }
          const from = scrollY
          if (!free()) el.scrollIntoView({ block: 'center' })
          return { ...centre(), free: free(), moved: Math.abs(scrollY - from) }
        })()`)
        if (!p?.free) throw new Error(`cannot tap ${selector} [${n}]`)
        taps++
        travelled += p.moved
        await tab.tap(p.x, p.y)
      },
      async back() { taps++; await tab.run('history.back()'); await tab.settle(400) },
      async shot(step) { if (opt.shots) writeFileSync(join(opt.shots, `${opt.name}-flow-${step}.png`), await tab.shot()) },
    }
  }

  {
    const r = await reader('/')
    await r.shot('1-home')
    await r.tap('.tray .sw')
    await r.shot('2-filters')
    await r.tap('dialog .seg button', 1)
    await r.tap('dialog .done')
    const filterTaps = r.taps()
    await r.tap('.list .pick', 6)
    await r.tap('.list .pick', 7)
    await r.shot('3-picked')
    const listY = await r.y()
    await r.tap('.tray .go')
    await r.shot('4-compare')
    const toCompare = r.taps()
    await r.tap('.compare thead .name')
    await r.shot('5-model')
    const opened = await r.path()
    const there = r.taps()
    // Both ways back that a reader has: the link on the page, and the button of the phone.
    let backs = 0
    while (await r.path() !== '/' && backs < 5) { await r.tap(await r.path() === '/compare' ? 'header nav a' : '.model .back'); backs++ }
    const q = await r.query()
    await r.shot('6-back')
    result.main = {
      filterTaps, toCompare, opened, toModel: there, tapsBackByLink: backs, tapsInAll: r.taps(),
      filterKept: q.on === 'local', chips: await r.tab.run('document.querySelectorAll(".chip").length'), picksKept: (q.sel ?? '').split(',').filter(Boolean).length,
      listAt: { before: listY, after: await r.y() }, scrolledPx: r.travelled(), errors: r.tab.errors,
    }
    await r.tab.close()
  }
  {
    const r = await reader('/?on=cloud')
    await r.tab.run('window.scrollTo(0, 2400)')
    await r.tab.settle()
    const y = await r.y()
    await r.tap('.list .name', await r.tab.run('[...document.querySelectorAll(".list .name")].findIndex((n) => n.getBoundingClientRect().top > 200)'))
    const left = await r.y()
    await r.back()
    result.phoneBack = { listAt: { before: y, after: await r.y() }, modelOpensAt: left, filterKept: (await r.query()).on === 'cloud' }
    await r.tap('.list .name', 24)
    await r.tap('.model .title .ctl')
    let presses = 0
    while (await r.path() !== '/' && presses < 5) { await r.back(); presses++ }
    result.pickOnModelPage = { backPresses: presses, picksKept: ((await r.query()).sel ?? '').split(',').filter(Boolean).length }
    await r.tab.close()
  }
  {
    const r = await reader('/')
    const inNav = await r.tab.run('[...document.querySelectorAll("header nav a")].some((a) => a.checkVisibility() && a.hash.startsWith("#/speed"))')
    await r.tap(inNav ? 'header nav a[href*="#/speed"]' : '.foot a[href*="#/speed"]')
    result.toSpeed = { taps: r.taps(), scrolledPx: r.travelled(), arrived: await r.path() }
    await r.tab.close()
  }
  {
    const r = await reader('/')
    await r.tap('.tray .sw')
    await r.tab.call('Input.synthesizeScrollGesture', { x: 195, y: 20, yDistance: -500, gestureSourceType: 'touch' })
    const behind = await r.y()
    await r.tab.call('Input.synthesizeScrollGesture', { x: 195, y: 400, yDistance: -900, gestureSourceType: 'touch' })
    result.openSheet = {
      pageMovedPx: Math.max(behind, await r.y()),
      doneOnScreen: await (async () => { const s = await reader('/'); await s.tap('.tray .sw'); const v = await s.tab.run('document.querySelector("dialog .done").getBoundingClientRect().bottom <= innerHeight'); await s.tab.close(); return v })(),
    }
    await r.tab.close()
  }
} finally {
  await chrome.close()
  server.close()
}
console.log(JSON.stringify(result, null, 2))
if (opt.out) writeFileSync(opt.out, JSON.stringify(result, null, 2))
const { main, phoneBack, pickOnModelPage, openSheet } = result
const near = (p) => Math.abs(p.before - p.after) < 8
process.exitCode = main.filterKept && main.picksKept === 2 && near(phoneBack.listAt) && pickOnModelPage.picksKept === 1 && openSheet.pageMovedPx === 0 && !main.errors.length ? 0 : 1
