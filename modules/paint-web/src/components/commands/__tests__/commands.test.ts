// The "annotate a screenshot" flow through the clipboard commands and the
// Engine on the real WASM core: paste one or two images, scale one with a
// grip, draw an arrow, add text, Select all, Copy. The browser clipboard and
// PNG encoding need a real browser, so `copyToClipboard` is replaced by a
// stand-in that keeps the pixels it is given.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Engine, Shape } from '../../../canvas/engine/engine'
import type { Pixels } from '../../../canvas/pixels/files'
import { copy, cut, pasteImage } from '../commands'

const clipboard: { last: Pixels | null } = { last: null }

vi.mock('../../../canvas/pixels/files', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../canvas/pixels/files')>()),
  copyToClipboard: async (image: Pixels) => {
    clipboard.last = { ...image, pixels: image.pixels.slice() }
  },
}))

const W = 600
const H = 300
const engines: Engine[] = []

async function engine(): Promise<Engine> {
  const e = await Engine.create(W, H)
  engines.push(e)
  return e
}

afterEach(() => {
  for (const e of engines.splice(0)) e.dispose()
  clipboard.last = null
})

type Color = [number, number, number, number]
const WHITE: Color = [255, 255, 255, 255]
const RED: Color = [255, 0, 0, 255]
const GREEN: Color = [0, 255, 0, 255]
const BLUE: Color = [0, 0, 255, 255]

function solid(width: number, height: number, color: Color): Pixels {
  const pixels = new Uint8Array(width * height * 4)
  for (let i = 0; i < pixels.length; i += 4) pixels.set(color, i)
  return { width, height, pixels }
}

/** Text as the text tool stamps it: a transparent 30 × 10 box, ink at (5, 2, 20, 6). */
function textBox(): Uint8Array {
  const pixels = new Uint8Array(30 * 10 * 4)
  for (let y = 2; y < 8; y++) for (let x = 5; x < 25; x++) pixels.set(BLUE, (y * 30 + x) * 4)
  return pixels
}

function drag(e: Engine, from: [number, number], to: [number, number]): void {
  e.beginStroke(from[0], from[1], 0)
  e.addPoint(to[0], to[1])
  e.endStroke(to[0], to[1])
}

function image(e: Engine): Uint8Array {
  return e.copyImageRect(0, 0, e.width, e.height)
}

function count(pixels: Uint8Array, color: Color): number {
  let n = 0
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i] === color[0] && pixels[i + 1] === color[1] && pixels[i + 2] === color[2] && pixels[i + 3] === color[3]) n++
  }
  return n
}

function isBlank(e: Engine): boolean {
  return count(image(e), WHITE) === e.width * e.height
}

/** Paste A, paste B, scale B with its corner grip, draw an arrow, stamp text. */
function compose(e: Engine): void {
  pasteImage(e, solid(60, 40, RED))
  pasteImage(e, solid(40, 20, GREEN), { x: 100, y: 10 })
  drag(e, [143, 33], [163, 43]) // the bottom-right grip, just outside (140, 30)
  e.setShape(Shape.ArrowRight)
  drag(e, [20, 80], [80, 120])
  e.stamp(110, 100, 30, 10, textBox())
}

describe('composing a picture and copying it back', () => {
  it('copies the composed picture, and each step undoes on its own', async () => {
    const e = await engine()
    compose(e)
    const composed = image(e)
    expect(count(composed, RED)).toBe(60 * 40)
    expect(count(composed, GREEN)).toBe(60 * 30)
    expect(count(composed, BLUE)).toBe(20 * 6)

    e.selectAll()
    expect(await copy(e)).toBe(true)
    expect(clipboard.last).toEqual({ width: W, height: H, pixels: composed })

    e.undo()
    expect(count(image(e), BLUE)).toBe(0) // the text
    e.undo()
    expect(count(image(e), GREEN)).toBe(60 * 30) // the arrow went, the image stays
    e.undo()
    expect(count(image(e), GREEN)).toBe(0) // the scaled image
    expect(count(image(e), RED)).toBe(60 * 40)
    e.undo()
    expect(isBlank(e)).toBe(true) // the first image
    expect(e.getState().canUndo).toBe(false)
  })

  it('copies a pasted image scaled with a grip without committing it', async () => {
    const e = await engine()
    pasteImage(e, solid(40, 20, GREEN))
    drag(e, [43, 23], [63, 33])

    expect(await copy(e)).toBe(true)
    expect(clipboard.last?.width).toBe(60)
    expect(clipboard.last?.height).toBe(30)
    expect(count(clipboard.last!.pixels, GREEN)).toBe(60 * 30)
    expect(e.copySelection()).not.toBeNull() // still selected
    expect(isBlank(e)).toBe(true) // still floating
  })

  it('cut copies a pasted image and removes it', async () => {
    const e = await engine()
    pasteImage(e, solid(40, 20, GREEN), { x: 10, y: 10 })
    await cut(e)
    expect(count(clipboard.last!.pixels, GREEN)).toBe(40 * 20)
    e.settle()
    expect(isBlank(e)).toBe(true)
  })

  it('copy without a selection copies nothing', async () => {
    const e = await engine()
    expect(await copy(e)).toBe(false)
    expect(clipboard.last).toBeNull()
  })

  it('pasting an image larger than the canvas enlarges the canvas first', async () => {
    const e = await engine()
    pasteImage(e, solid(800, 400, RED))
    expect([e.width, e.height]).toEqual([800, 400])
    e.settle()
    expect(count(image(e), RED)).toBe(800 * 400)

    e.undo() // the paste
    expect([e.width, e.height]).toEqual([800, 400])
    expect(isBlank(e)).toBe(true)
    e.undo() // the canvas size
    expect([e.width, e.height]).toEqual([W, H])
  })
})
