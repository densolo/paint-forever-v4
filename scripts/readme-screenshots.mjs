#!/usr/bin/env node
// Regenerates the README screenshots: opens Paint Forever in headless Chrome,
// draws two pictures with window.paintForever, and saves the app window as
// PNGs in _docs/images/, plus the link-preview image public/og-image.png. Uses the Chrome DevTools Protocol directly (Node 22's
// built-in WebSocket), so it needs no packages.
//
//   node scripts/readme-screenshots.mjs [--url http://localhost:5173]
//
// The default URL is the live site. Set CHROME to use another Chrome binary.
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, '_docs', 'images')
const APP = process.argv.includes('--url') ? process.argv[process.argv.indexOf('--url') + 1] : 'https://paint-forever.dc8.app'
const LANDING = 'https://dc8.app'
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const PORT = 9333
const WIDTH = 1280
const HEIGHT = 780

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// --- A minimal CDP client ------------------------------------------------------

async function connect() {
  for (let i = 0; i < 50; i++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
      const page = targets.find((t) => t.type === 'page')
      if (page) return client(page.webSocketDebuggerUrl)
    } catch {
      // Chrome is still starting.
    }
    await sleep(200)
  }
  throw new Error('Chrome did not start')
}

function client(url) {
  const ws = new WebSocket(url)
  let id = 0
  const pending = new Map()
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data)
    const p = pending.get(msg.id)
    if (!p) return
    pending.delete(msg.id)
    if (msg.error) p.reject(new Error(msg.error.message))
    else p.resolve(msg.result)
  }
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      pending.set(++id, { resolve, reject })
      ws.send(JSON.stringify({ id, method, params }))
    })
  return new Promise((resolve) => {
    ws.onopen = () => resolve({ send, close: () => ws.close() })
  })
}

async function evaluate(cdp, expression) {
  const { result, exceptionDetails } = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
  return result.value
}

async function open(cdp, url, ready) {
  await cdp.send('Page.navigate', { url })
  for (let i = 0; i < 100; i++) {
    await sleep(200)
    if (await evaluate(cdp, `document.readyState === 'complete' && (${ready})`).catch(() => false)) return
  }
  throw new Error(`${url} did not become ready`)
}

async function capture(cdp, file, clip) {
  await sleep(400) // let the renderer draw the last frame
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { scale: 1, ...clip } } : {}) })
  writeFileSync(file, Buffer.from(data, 'base64'))
  console.log('wrote', file)
}

// --- The pictures ---------------------------------------------------------------

/** A small scene that shows the tools: fill, shapes, brushes, pencil and text. */
const SCENE = `(async () => {
  const pf = window.paintForever
  pf.newImage(1000, 500)
  pf.fill(5, 5, { color: '#a5d7e9' })                                        // sky
  pf.shape('oval', 760, 40, 120, 120, { outline: '#ff8000', fill: '#f9c93b', size: 3 })
  for (const [x0, y0, x1, y1] of [[820, 18, 820, 0], [820, 182, 820, 200], [738, 100, 718, 100], [902, 100, 922, 100],
    [762, 42, 748, 28], [878, 42, 892, 28], [762, 158, 748, 172], [878, 158, 892, 172]]) {
    pf.line(x0, y0, x1, y1, { color: '#ff8000', size: 3 })                     // sun rays
  }
  for (const [x, y, w, h] of [[90, 50, 120, 50], [140, 35, 110, 55], [190, 55, 100, 40], [470, 80, 90, 40], [510, 68, 90, 45]]) {
    pf.shape('oval', x, y, w, h, { outline: false, fill: '#ffffff' })        // clouds
  }
  pf.shape('oval', -200, 330, 760, 360, { outline: false, fill: '#8cc63f' }) // hills
  pf.shape('oval', 380, 360, 820, 340, { outline: false, fill: '#bfe242' })
  pf.shape('rectangle', 170, 250, 210, 150, { outline: '#7f1b1b', fill: '#f5b3c8', size: 3 }) // house
  pf.shape('triangle', 150, 165, 250, 88, { outline: '#7f1b1b', fill: '#b5513a', size: 3 })
  pf.shape('rectangle', 250, 320, 50, 80, { outline: '#7f1b1b', fill: '#7f4f2a', size: 3 })
  pf.shape('rectangle', 190, 280, 44, 40, { outline: '#7f1b1b', fill: '#a5d7e9', size: 3 })
  pf.shape('rectangle', 316, 280, 44, 40, { outline: '#7f1b1b', fill: '#a5d7e9', size: 3 })
  pf.shape('rectangle', 660, 250, 26, 120, { outline: '#4a2c17', fill: '#7f4f2a', size: 2 })  // tree
  pf.shape('oval', 600, 150, 150, 130, { outline: '#2f6b1f', fill: '#3f9a2a', size: 3 })
  pf.brush([[630, 200], [660, 180], [700, 210], [720, 190]], { style: 'crayon', color: '#2f6b1f', size: 16 })
  pf.brush([[620, 240], [670, 230], [720, 250]], { style: 'crayon', color: '#5fbf3a', size: 16 })
  for (const [x, y, c] of [[470, 430, '#e81123'], [520, 450, '#ffffff'], [570, 425, '#f9c93b'], [800, 440, '#e81123'], [860, 420, '#c6c0e5']]) {
    pf.brush([[x, y], [x + 1, y]], { style: 'oil', color: c, size: 16 })      // flowers
  }
  pf.brush([[620, 478], [700, 468], [780, 480]], { style: 'airbrush', color: '#5c8f1f', size: 24 })
  pf.pencil([[400, 120], [410, 112], [420, 120], [430, 112], [440, 120]], { color: '#333333' }) // birds
  pf.pencil([[300, 150], [308, 144], [316, 150], [324, 144], [332, 150]], { color: '#333333' })
  pf.shape('star-5', 940, 440, 44, 44, { outline: '#ff8000', fill: '#f9c93b', size: 2 })
  pf.text(24, 440, 'Paint Forever', { size: 30, bold: true, color: '#1d3557' })
})()`

/** The everyday flow: two pasted images, a box, an arrow and text. */
const annotate = (shot, row) => `(async () => {
  const pf = window.paintForever
  pf.newImage(1000, 500)
  const s = 640 / ${shot.width}
  await pf.pasteImage(${JSON.stringify(shot.dataUrl)}, { x: 20, y: 20, width: 640 })
  await pf.pasteImage('/icon-256.png', { x: 820, y: 40, width: 128 })
  const box = { x: 20 + ${row.x} * s - 18, y: 20 + ${row.y} * s - 16, w: ${row.width} * s + 36, h: ${row.height} * s + 32 }
  pf.shape('rounded-rectangle', box.x, box.y, box.w, box.h, { outline: '#d9534f', fill: false, size: 4 })
  pf.shape('arrow-left', box.x + box.w + 16, box.y + box.h / 2 - 28, 150, 56, { outline: false, fill: '#d9534f' })
  pf.text(box.x + box.w + 10, box.y + box.h / 2 + 40, 'Try it in\\nyour browser', { size: 26, bold: true, color: '#d9534f' })
  pf.line(820, 180, 948, 180, { color: '#1979ca', size: 2 })
  pf.text(812, 186, 'the app icon', { size: 18, color: '#1979ca' })
})()`

// --- Run ----------------------------------------------------------------------------

mkdirSync(OUT, { recursive: true })
const profile = mkdtempSync(join(tmpdir(), 'pf-shots-'))
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', 'about:blank',
], { stdio: 'ignore' })

try {
  const cdp = await connect()
  await cdp.send('Page.enable')
  await cdp.send('Runtime.enable')

  // The dc8.app landing page, to paste into the second picture.
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 900, height: 560, deviceScaleFactor: 1, mobile: false })
  await open(cdp, LANDING, `!!document.querySelector('.app')`)
  const row = await evaluate(cdp, `(() => { const r = document.querySelector('.app').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height } })()`)
  const footer = await evaluate(cdp, `Math.floor(document.querySelector('footer').getBoundingClientRect().top) - 16`)
  // Cropped above the footer.
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 900, height: footer, scale: 1 } })
  const shot = { width: 900, dataUrl: `data:image/png;base64,${data}` }

  // The app, at 2x for sharp README images.
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 2, mobile: false })
  await open(cdp, APP, `!!window.paintForever`)
  await evaluate(cdp, SCENE)
  await capture(cdp, join(OUT, 'screenshot-drawing.png'))
  // The link-preview image (Open Graph): 1200 × 630, title bar to canvas.
  await capture(cdp, join(ROOT, 'modules', 'paint-web', 'public', 'og-image.png'), { x: 0, y: 0, width: 1010, height: 530, scale: 1200 / 1010 / 2 })

  await evaluate(cdp, annotate(shot, row))
  await capture(cdp, join(OUT, 'screenshot-annotate.png'))
  cdp.close()
} finally {
  chrome.kill()
  await sleep(300)
  rmSync(profile, { recursive: true, force: true })
}
