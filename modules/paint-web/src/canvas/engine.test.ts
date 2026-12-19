// Integration tests: the Engine and History driving the real WASM core.
import { afterEach, describe, expect, it } from 'vitest'
import { Engine, Tool } from './engine'

const W = 600
const H = 300
const engines: Engine[] = []

async function engine(): Promise<Engine> {
  const e = await Engine.create(W, H)
  e.setThickness(4)
  engines.push(e)
  return e
}

afterEach(() => {
  for (const e of engines.splice(0)) e.dispose()
})

/** A one-point stroke with the given button (0 primary, 2 secondary). */
function dab(e: Engine, x: number, y: number, button = 0): void {
  e.beginStroke(x, y, button)
  e.endStroke(x, y)
}

function pixel(e: Engine, x: number, y: number): number[] {
  return [...e.copyImageRect(x, y, 1, 1)]
}

const WHITE = [255, 255, 255, 255]
const BLACK = [0, 0, 0, 255]
const RED = [255, 0, 0, 255]

describe('Engine on the WASM core', () => {
  it('draws, undoes and redoes', async () => {
    const e = await engine()
    expect(e.getHistory()).toEqual({ canUndo: false, canRedo: false })

    dab(e, 10, 10)
    expect(pixel(e, 10, 10)).toEqual(BLACK)
    expect(e.getHistory()).toEqual({ canUndo: true, canRedo: false })

    e.undo()
    expect(pixel(e, 10, 10)).toEqual(WHITE)
    expect(e.getHistory()).toEqual({ canUndo: false, canRedo: true })

    e.redo()
    expect(pixel(e, 10, 10)).toEqual(BLACK)
    expect(e.getHistory()).toEqual({ canUndo: true, canRedo: false })
  })

  it('stores one step per stroke, holding only the stroke area', async () => {
    const e = await engine()
    e.beginStroke(100, 100, 0)
    e.addPoint(110, 100)
    e.addPoint(120, 100)
    e.endStroke(120, 100)
    const { undoIds } = e.history.layout()
    expect(undoIds).toHaveLength(1)
    expect(e.history.totalBytes).toBe(24 * 4 * 4) // 24 x 4 px rectangle
  })

  it('undoes a full fill back to the exact pixels', async () => {
    const e = await engine()
    dab(e, 50, 50)
    dab(e, 300, 200, 2) // secondary color: white on white, no visible change
    const before = e.copyImageRect(0, 0, W, H)

    e.setTool(Tool.Fill)
    e.setPrimaryColor('#ff0000')
    dab(e, 1, 1)
    expect(pixel(e, 599, 299)).toEqual(RED)
    expect(pixel(e, 50, 50)).toEqual(BLACK) // the dab is a wall

    e.undo()
    expect(e.copyImageRect(0, 0, W, H)).toEqual(before)
  })

  it('a new stroke clears redo', async () => {
    const e = await engine()
    dab(e, 10, 10)
    e.undo()
    dab(e, 20, 20)
    expect(e.getHistory()).toEqual({ canUndo: true, canRedo: false })
    expect(pixel(e, 10, 10)).toEqual(WHITE)
  })

  it('undo during a stroke cancels the stroke and undoes the previous step', async () => {
    const e = await engine()
    dab(e, 10, 10)
    e.beginStroke(200, 200, 0)
    e.undo()
    expect(e.inGesture()).toBe(false)
    expect(pixel(e, 10, 10)).toEqual(WHITE)
    expect(pixel(e, 200, 200)).toEqual(WHITE)
    e.endStroke(200, 200) // a late pointer-up commits nothing
    expect(pixel(e, 200, 200)).toEqual(WHITE)
  })

  it('numbers every action and notifies listeners', async () => {
    const e = await engine()
    const start = e.seq
    let calls = 0
    const off = e.onAction(() => calls++)
    dab(e, 10, 10)
    e.undo()
    off()
    e.redo()
    expect(e.seq).toBe(start + 4)
    expect(calls).toBe(3)
  })

  it('tracks image changes for persistence, not strokes in progress', async () => {
    const e = await engine()
    e.takeImageChanges()
    e.beginStroke(10, 10, 0)
    expect(e.takeImageChanges()).toBeNull()
    e.endStroke(10, 10)
    expect(e.takeImageChanges()).toEqual({ x: 8, y: 8, w: 4, h: 4 })
    e.undo()
    expect(e.takeImageChanges()).toEqual({ x: 8, y: 8, w: 4, h: 4 })
  })
})
