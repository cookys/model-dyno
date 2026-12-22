/** A built site on a local port and a headless Chrome beside it, spoken to over the DevTools protocol. Node only. */
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join, normalize } from 'node:path'

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' }

export function serve(dir, port) {
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(req.url.split('?')[0]))
    const file = join(dir, path === '/' ? 'index.html' : path)
    if (!file.startsWith(normalize(dir)) || !existsSync(file) || !statSync(file).isFile()) return void res.writeHead(404).end()
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file))
  })
  return new Promise((ok, no) => server.once('error', no).listen(port, '127.0.0.1', () => ok(server)))
}

export async function openChrome() {
  const profile = mkdtempSync(join(tmpdir(), 'dyno-chrome-'))
  const chrome = spawn(process.env.CHROME ?? 'google-chrome', [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--disable-gpu', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] })
  const address = await new Promise((ok, no) => {
    let text = ''
    chrome.stderr.on('data', (d) => {
      text += d
      const m = /DevTools listening on (ws:\S+)/.exec(text)
      if (m) ok(m[1])
    })
    chrome.once('exit', () => no(new Error(`Chrome did not start: ${text}`)))
  })
  const socket = new WebSocket(address)
  await new Promise((ok) => socket.addEventListener('open', ok, { once: true }))
  let id = 0
  const waiting = new Map()
  const listeners = new Set()
  socket.addEventListener('message', ({ data }) => {
    const m = JSON.parse(data)
    if (!m.id) return listeners.forEach((f) => f(m))
    const { ok, no } = waiting.get(m.id)
    waiting.delete(m.id)
    m.error ? no(new Error(m.error.message)) : ok(m.result)
  })
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => {
    waiting.set(++id, { ok, no })
    socket.send(JSON.stringify({ id, method, params, sessionId }))
  })
  return {
    /** A tab of its own, with its own storage. */
    async page({ width, height, touch, dark = false, scale = 1, calm = false }) {
      const { browserContextId } = await send('Target.createBrowserContext')
      const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId })
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
      const call = (method, params) => send(method, params, sessionId)
      const errors = []
      const watch = (m) => {
        if (m.sessionId !== sessionId) return
        if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text)
        if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '))
        if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(`${m.params.entry.text} ${m.params.entry.url ?? ''}`)
      }
      listeners.add(watch)
      for (const d of ['Page', 'Runtime', 'Log']) await call(`${d}.enable`)
      const resize = (w, h, mobile = touch) => call('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: scale, mobile })
      await resize(width, height)
      if (touch) await call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
      await call('Emulation.setEmulatedMedia', { features: [
        { name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' },
        { name: 'prefers-reduced-motion', value: calm ? 'reduce' : 'no-preference' },
      ] })
      await call('Page.addScriptToEvaluateOnNewDocument', { source: `
        window.__shifts = [];
        new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__shifts.push({ value: e.value, at: Math.round(e.startTime), who: e.sources.map((s) => s.node && (s.node.className?.baseVal ?? s.node.className ?? s.node.nodeName)) }) })
          .observe({ type: 'layout-shift', buffered: true });` })

      const run = async (expression) => {
        const r = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
        return r.result.value
      }
      /** Runs in the page until it is true, checked once a frame. */
      const until = (test, ms = 8000) => run(`new Promise((ok, no) => {
        const end = performance.now() + ${ms}
        const look = () => { let v; try { v = ${test} } catch { v = false } v ? ok(true) : performance.now() > end ? no(new Error(${JSON.stringify(`never true: ${test}`)})) : requestAnimationFrame(look) }
        look()
      })`)
      const settle = (ms = 250) => run(`document.fonts.ready.then(() => new Promise((ok) => setTimeout(ok, ${ms})))`)
      return {
        call, run, until, settle, resize, errors,
        async open(url) {
          await call('Page.navigate', { url })
          await until('document.querySelector("main h1")')
          await settle()
        },
        async tap(x, y) {
          if (touch) {
            await call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
            await call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
          } else for (const type of ['mousePressed', 'mouseReleased']) await call('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 })
          await settle()
        },
        async shot(full = false) {
          const { cssContentSize: size } = await call('Page.getLayoutMetrics')
          const clip = full ? { x: 0, y: 0, width, height: Math.min(size.height, 16000 / scale), scale: 1 } : undefined
          const { data } = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full, clip })
          return Buffer.from(data, 'base64')
        },
        async close() {
          listeners.delete(watch)
          await send('Target.disposeBrowserContext', { browserContextId })
        },
      }
    },
    async close() {
      const gone = new Promise((ok) => chrome.once('exit', ok))
      await send('Browser.close').catch(() => {})
      await gone
      socket.close()
      rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
    },
  }
}
