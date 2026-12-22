/**
 * Every page at six widths in both languages: sideways overflow, tap targets under 44 px,
 * words and numbers broken over two lines, layout shift and console errors.
 *
 *   node scripts/check-layout.mjs [--dist dist] [--port 19310] [--out result.json] [--shots dir --name after]
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { openChrome, serve } from './cdp.mjs'

const { values: opt } = parseArgs({ options: {
  dist: { type: 'string', default: 'dist' }, port: { type: 'string', default: '19310' }, out: { type: 'string' },
  shots: { type: 'string' }, name: { type: 'string', default: 'after' }, dark: { type: 'boolean', default: false },
} })
const PAGES = {
  explore: '/', compare: '/compare?sel=qwen3.8-27b,glm-5.3', model: '/model/qwen3.8-27b', speed: '/speed',
  roles: '/roles', findings: '/findings', method: '/method',
}
const WIDTHS = [360, 390, 768, 1024, 1280, 1440]
const TOUCH_UP_TO = 1024

/** Runs in the page. The window is made as tall as the page first, so that every point can be probed. */
function measure(touch) {
  const wide = document.documentElement.clientWidth
  const name = (el) => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 30)}"`
  const shown = (el) => el.checkVisibility({ visibilityProperty: true }) && el.getClientRects().length > 0 && !el.closest('.sr, .skip')
  const scrolls = (el) => { for (let p = el.parentElement; p; p = p.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowX)) return true; return false }

  const outside = [...document.querySelectorAll('.nx *')].filter((el) => shown(el) && !scrolls(el) && el.getBoundingClientRect().right > wide + 1).map(name)

  // A tap target is as large as the area that answers to it, not as large as its box.
  const small = []
  const inline = []
  if (touch) for (const el of document.querySelectorAll('a[href], button, select, input, summary')) {
    if (!shown(el) || el.disabled) continue
    const target = el.matches('input') ? el.closest('label') ?? el : el
    target.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'instant' })
    const r = (target.getClientRects().length > 1 ? target.getClientRects()[0] : target.getBoundingClientRect())
    const cx = r.left + r.width / 2
    const cy = r.top + r.height / 2
    const mine = (x, y) => { const at = document.elementFromPoint(x, y); return !!at && (target.contains(at) || at.closest('a[href], button, select, summary, label') === target) }
    const reach = (dx, dy) => { let n = 0; while (n < 400 && mine(cx + dx * (n + 1), cy + dy * (n + 1))) n++; return n }
    const w = reach(-1, 0) + reach(1, 0) + 1
    const h = reach(0, -1) + reach(0, 1) + 1
    if (w >= 43 && h >= 43) continue
    // A link inside a sentence is as tall as the sentence.
    const words = el.matches('a, button.link') && getComputedStyle(el).display.startsWith('inline') && [...el.parentElement.childNodes].some((n) => n.nodeType === 3 && /[\p{L}\d]/u.test(n.data))
    ;(words ? inline : small).push(`${name(el)} ${w}x${h}`)
  }
  window.scrollTo(0, 0)

  const broken = []
  const walk = document.createTreeWalker(document.querySelector('.nx'), NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  while (walk.nextNode()) {
    const node = walk.currentNode
    if (!node.data.trim() || !shown(node.parentElement) || node.parentElement.closest('svg, code, option, select')) continue
    for (const m of node.data.matchAll(/[\w$%.,/:+×-]*\d[\w$%.,/:+×-]*/g)) {
      range.setStart(node, m.index)
      range.setEnd(node, m.index + m[0].length)
      if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) broken.push(m[0])
    }
  }
  return { overflow: Math.max(0, document.documentElement.scrollWidth - wide), outside, small, inline, broken }
}

const server = await serve(opt.dist, Number(opt.port))
const chrome = await openChrome()
const rows = []
try {
  if (opt.shots) mkdirSync(opt.shots, { recursive: true })
  for (const [page, path] of Object.entries(PAGES)) for (const width of WIDTHS) for (const lang of ['zh', 'en']) {
    const touch = width <= TOUCH_UP_TO
    const height = width < 720 ? 780 : width <= TOUCH_UP_TO ? 1024 : 900
    const tab = await chrome.page({ width, height, touch, dark: opt.dark })
    // Chrome reports no layout shift while it plays a phone: that part is watched as a small window.
    await tab.resize(width, height, false)
    await tab.open(`http://127.0.0.1:${opt.port}/#${path}${path.includes('?') ? '&' : '?'}lang=${lang}`)
    const shifts = await tab.run('window.__shifts')
    await tab.resize(width, height)
    await tab.settle(80)
    if (opt.shots) {
      const file = `${opt.name}-${page}-${width}${lang === 'en' ? '-en' : ''}${opt.dark ? '-dark' : ''}.png`
      writeFileSync(join(opt.shots, file), await tab.shot(width < 720))
    }
    await tab.resize(width, Math.min(30000, 200 + await tab.run('document.documentElement.scrollHeight')))
    await tab.settle(50)
    const found = await tab.run(`(${measure})(${touch})`)
    rows.push({ page, width, lang, cls: Number(shifts.reduce((n, s) => n + s.value, 0).toFixed(4)), shifts, errors: tab.errors, ...found })
    await tab.close()
  }
} finally {
  await chrome.close()
  server.close()
}

const total = (f) => rows.reduce((n, r) => n + f(r), 0)
const table = rows.map((r) => ({
  page: r.page, width: r.width, lang: r.lang, overflow: r.overflow, outside: r.outside.length, under44: r.small.length,
  inText: r.inline.length, broken: r.broken.length, cls: r.cls, errors: r.errors.length,
}))
const summary = {
  views: rows.length, overflowing: rows.filter((r) => r.overflow > 0 || r.outside.length).length, under44: total((r) => r.small.length),
  linksInText: total((r) => r.inline.length), brokenNumbers: total((r) => r.broken.length), worstCls: Math.max(...rows.map((r) => r.cls)), consoleErrors: total((r) => r.errors.length),
}
console.table(table)
console.log(summary)
if (opt.out) writeFileSync(opt.out, JSON.stringify({ summary, rows }, null, 1))
process.exitCode = summary.overflowing || summary.under44 || summary.consoleErrors || summary.brokenNumbers || summary.worstCls > 0.1 ? 1 : 0
