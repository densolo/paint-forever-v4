import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { openCanvas } from './canvas'

// Reference pictures: each test draws with a group of tools through the page
// API and always keeps a picture of the canvas (and one of the whole window),
// attached to the HTML report and saved in test-results/, so the CI artifacts
// show how the tools looked at that commit. They check little beyond "something
// was drawn"; pixel-exact behavior is the Rust tests' job.

const BRUSHES = ['brush', 'calligraphy-1', 'calligraphy-2', 'airbrush', 'oil', 'crayon', 'marker', 'natural-pencil', 'watercolor']
const SHAPES = [
  'oval', 'rectangle', 'rounded-rectangle', 'triangle', 'right-triangle', 'diamond',
  'pentagon', 'hexagon', 'arrow-right', 'arrow-left', 'arrow-up', 'arrow-down',
  'star-4', 'star-5', 'star-6', 'callout-rounded', 'callout-oval', 'callout-cloud',
]

/** A gentle wave from (x0, y) to (x1, y). */
function wave(x0: number, x1: number, y: number, amplitude = 10): [number, number][] {
  const points: [number, number][] = []
  for (let x = x0; x <= x1; x += 4) points.push([x, y + Math.round(amplitude * Math.sin((x - x0) / 25))])
  return points
}

/** Keeps a picture of the canvas, and optionally the whole window, for this test. */
async function keep(page: Page, info: TestInfo, name: string, window = false): Promise<void> {
  const canvasPath = info.outputPath(`${name}.png`)
  await page.locator('.page').screenshot({ path: canvasPath })
  await info.attach(name, { path: canvasPath, contentType: 'image/png' })
  if (window) {
    const windowPath = info.outputPath(`${name}-window.png`)
    await page.screenshot({ path: windowPath })
    await info.attach(`${name} (window)`, { path: windowPath, contentType: 'image/png' })
  }
}

async function notBlank(page: Page): Promise<void> {
  expect(await page.evaluate(() => window.paintForever.getState().canUndo)).toBe(true)
}

test('brushes', async ({ page }, info) => {
  await openCanvas(page, 760, 520)
  await page.evaluate(
    ([names, rows]) => {
      const pf = window.paintForever
      names.forEach((style, i) => {
        const y = 30 + i * 54
        pf.text(10, y - 8, style, { size: 12, color: '#000000' })
        pf.brush(rows[i], { style, color: '#1f4e9c', size: 8 })
      })
    },
    [BRUSHES, BRUSHES.map((_, i) => wave(150, 740, 30 + i * 54))] as const,
  )
  await notBlank(page)
  await keep(page, info, 'brushes', true)
})

test('shapes', async ({ page }, info) => {
  await openCanvas(page, 760, 400)
  await page.evaluate((kinds) => {
    const pf = window.paintForever
    kinds.forEach((kind, i) => {
      const x = 15 + (i % 6) * 124
      const y = 15 + Math.floor(i / 6) * 128
      pf.shape(kind, x, y, 100, 80, { outline: '#202020', fill: i % 2 ? '#f2b134' : false, size: 3 })
      pf.text(x, y + 88, kind, { size: 11, color: '#000000' })
    })
  }, SHAPES)
  await notBlank(page)
  await keep(page, info, 'shapes')
})

test('pencil, line, eraser, fill and text', async ({ page }, info) => {
  await openCanvas(page, 760, 360)
  await page.evaluate(
    ([scribble]) => {
      const pf = window.paintForever
      pf.text(10, 8, 'pencil', { size: 12, color: '#000000' })
      pf.pencil(scribble, { color: '#000000', size: 1 })
      pf.text(10, 88, 'line 1 / 3 / 5 / 8 px', { size: 12, color: '#000000' })
      ;[1, 3, 5, 8].forEach((size, i) => pf.line(10 + i * 90, 160, 80 + i * 90, 115, { color: '#c0392b', size }))
      pf.text(400, 8, 'fill', { size: 12, color: '#000000' })
      pf.shape('oval', 400, 30, 150, 100, { outline: '#000000', fill: false, size: 2 })
      pf.fill(475, 80, { color: '#4caf50' })
      pf.text(400, 150, 'eraser', { size: 12, color: '#000000' })
      // Filled with the bucket (Color 1): the eraser paints Color 2, which stays white.
      pf.shape('rectangle', 400, 172, 300, 60, { outline: '#7d3c98', fill: false, size: 1 })
      pf.fill(550, 200, { color: '#7d3c98' })
      pf.eraser([[410, 202], [690, 202]], { size: 10 })
      pf.text(10, 200, 'Text: The quick brown fox', { size: 20, color: '#1f4e9c' })
      pf.text(10, 240, 'bold italic underline', { size: 16, bold: true, italic: true, underline: true, color: '#000000' })
      pf.text(10, 280, 'on a background', { size: 16, color: '#ffffff', background: '#202020' })
    },
    [wave(10, 350, 50, 20)] as const,
  )
  await notBlank(page)
  await keep(page, info, 'tools')
})
