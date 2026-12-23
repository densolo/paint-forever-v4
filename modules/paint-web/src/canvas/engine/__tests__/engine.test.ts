// Integration tests: the Engine and History driving the real WASM core.
import { afterEach, describe, expect, it } from 'vitest'
import { Engine, Rotation, Shape, Tool } from '../engine'

const W = 600
const H = 300
const engines: Engine[] = []

async function engine(): Promise<Engine> {
  const e = await Engine.create(W, H)
  e.setSize(4)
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

function undoState(e: Engine) {
  const { canUndo, canRedo } = e.getState()
  return { canUndo, canRedo }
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
    expect(undoState(e)).toEqual({ canUndo: false, canRedo: false })

    dab(e, 10, 10)
    expect(pixel(e, 10, 10)).toEqual(BLACK)
    expect(undoState(e)).toEqual({ canUndo: true, canRedo: false })

    e.undo()
    expect(pixel(e, 10, 10)).toEqual(WHITE)
    expect(undoState(e)).toEqual({ canUndo: false, canRedo: true })

    e.redo()
    expect(pixel(e, 10, 10)).toEqual(BLACK)
    expect(undoState(e)).toEqual({ canUndo: true, canRedo: false })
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
    expect(undoState(e)).toEqual({ canUndo: true, canRedo: false })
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

  it('undoes and redoes size changes (whole-image steps)', async () => {
    const e = await engine()
    dab(e, 10, 10)
    e.setCanvasSize(100, 50)
    expect(e.getState()).toMatchObject({ width: 100, height: 50 })
    e.rotate(Rotation.Right)
    expect(e.getState()).toMatchObject({ width: 50, height: 100 })

    e.undo()
    expect(e.getState()).toMatchObject({ width: 100, height: 50 })
    e.undo()
    expect(e.getState()).toMatchObject({ width: W, height: H })
    expect(pixel(e, 10, 10)).toEqual(BLACK)

    e.redo()
    e.redo()
    expect(e.getState()).toMatchObject({ width: 50, height: 100 })
    // The dab at (10, 10) of a 100 x 50 image is at (39, 10) after a right turn.
    expect(pixel(e, 39, 10)).toEqual(BLACK)
  })

  it('crops to the selection', async () => {
    const e = await engine()
    dab(e, 30, 30)
    e.setTool(Tool.RectSelect)
    e.beginStroke(20, 20, 0)
    e.addPoint(60, 50)
    e.endStroke(60, 50)
    expect(e.getState().hasSelection).toBe(true)
    expect(e.selectionOrImageSize()).toEqual({ w: 40, h: 30 })
    e.crop()
    expect(e.getState()).toMatchObject({ width: 40, height: 30, hasSelection: false })
    expect(pixel(e, 10, 10)).toEqual(BLACK)
  })

  it('the transparent color clears, is picked back, and new area follows Color 2', async () => {
    const e = await engine()
    e.setPrimaryColor('transparent')
    e.setTool(Tool.Fill)
    expect(e.cutPixels({ x: 0, y: 0, w: 10, h: 10 })).toBeNull()
    e.beginStroke(5, 5, 0)
    // The hole shows before the release; the image has it after.
    expect([...e.cutPixels({ x: 0, y: 0, w: 1, h: 1 })!]).toEqual([0, 0, 0, 0])
    expect([...e.copyImageRect(0, 0, 1, 1)]).toEqual([255, 255, 255, 255])
    e.endStroke(5, 5)
    expect([...e.copyImageRect(0, 0, 1, 1)]).toEqual([0, 0, 0, 0])
    e.setPrimaryColor('#123456')
    e.setTool(Tool.Picker)
    e.beginStroke(5, 5, 0)
    e.endStroke(5, 5)
    expect(e.getState().primary).toBe('transparent')
    e.setSecondaryColor('transparent')
    const w = e.width
    e.setCanvasSize(w + 10, e.height)
    expect([...e.copyImageRect(w + 5, 0, 1, 1)]).toEqual([0, 0, 0, 0])
    e.undo()
    e.undo()
    expect([...e.copyImageRect(0, 0, 1, 1)]).toEqual([255, 255, 255, 255])
  })

  it('the color picker sets Color 1, or Color 2 when it is active', async () => {
    const e = await engine()
    e.setPrimaryColor('#123456')
    dab(e, 10, 10)
    e.setPrimaryColor('#000000')
    e.setTool(Tool.Picker)
    dab(e, 10, 10)
    expect(e.getState().primary).toBe('#123456')

    e.setColorSlot(2)
    dab(e, 100, 100)
    expect(e.getState()).toMatchObject({ primary: '#123456', secondary: '#ffffff' })
    dab(e, 10, 10, 0)
    expect(e.getState().secondary).toBe('#123456')
  })

  it('selecting a brush selects the brush tool and a size it supports', async () => {
    const e = await engine()
    e.setBrush(4) // Oil
    const state = e.getState()
    expect(state.tool).toBe(Tool.Brush)
    expect(Engine.brushSizes(4)).toContain(state.brushThickness)
  })

  it('pastes as a floating selection and stamps text as one step', async () => {
    const e = await engine()
    const red = new Uint8Array(10 * 10 * 4).map((_, i) => (i % 4 === 0 || i % 4 === 3 ? 255 : 0))
    e.paste(5, 5, 10, 10, red)
    expect(pixel(e, 8, 8)).toEqual(WHITE) // floating, not committed
    e.settle()
    expect(pixel(e, 8, 8)).toEqual(RED)

    const ink = new Uint8Array(4 * 4 * 4).fill(0)
    ink.set([0, 0, 255, 255], 0) // one blue pixel, the rest transparent
    e.stamp(100, 100, 4, 4, ink)
    expect(pixel(e, 100, 100)).toEqual([0, 0, 255, 255])
    expect(pixel(e, 101, 101)).toEqual(WHITE)
    e.undo()
    expect(pixel(e, 100, 100)).toEqual(WHITE)
  })

  it('opening an image replaces the document and its history', async () => {
    const e = await engine()
    dab(e, 10, 10)
    e.loadImage(2, 3, new Uint8Array(2 * 3 * 4).fill(255))
    expect(e.getState()).toMatchObject({ width: 2, height: 3, canUndo: false, canRedo: false })
  })

  it('shows grips on an editable line and moves an end by its grip', async () => {
    const e = await engine()
    e.setTool(Tool.Line)
    e.beginStroke(10, 20, 0)
    e.addPoint(90, 20)
    e.endStroke(90, 20)
    expect(e.overlay().handles).toEqual([{ x: 10, y: 20 }, { x: 90, y: 20 }])

    e.beginStroke(90, 20, 0)
    e.addPoint(90, 80)
    e.endStroke(90, 80)
    expect(e.overlay().handles).toEqual([{ x: 10, y: 20 }, { x: 90, y: 80 }])

    e.settle()
    expect(e.overlay().handles).toEqual([])
    expect(e.getState().canUndo).toBe(true)
  })

  it('draws an editable shape and commits it as one step', async () => {
    const e = await engine()
    e.setShape(Shape.Rectangle)
    expect(e.getState()).toMatchObject({ tool: Tool.Shape, shape: Shape.Rectangle, outline: true, fill: false })
    e.setSize(1)
    e.beginStroke(10, 10, 0)
    e.addPoint(50, 30)
    e.endStroke(50, 30)
    expect(pixel(e, 10, 10)).toEqual(WHITE) // still editable, in the preview
    expect(e.overlay().frame).toEqual({ x: 10, y: 10, w: 41, h: 21 })

    e.setFill(true) // the editable shape follows the menu
    e.setSecondaryColor('#ff0000')
    e.settle()
    expect(pixel(e, 10, 10)).toEqual(BLACK)
    expect(pixel(e, 30, 20)).toEqual(RED)
    expect(undoState(e)).toEqual({ canUndo: true, canRedo: false })
    e.undo()
    expect(pixel(e, 10, 10)).toEqual(WHITE)
    expect(pixel(e, 30, 20)).toEqual(WHITE)
  })

  it('Shift draws a square, and rotate turns an editable shape', async () => {
    const e = await engine()
    e.setShape(Shape.Oval)
    e.setShift(true)
    e.beginStroke(10, 10, 0)
    e.addPoint(60, 20)
    e.endStroke(60, 20)
    e.setShift(false)
    expect(e.overlay().frame).toEqual({ x: 10, y: 10, w: 51, h: 51 })

    e.beginStroke(30, 30, 0) // inside: resize from nothing, a move by 0
    e.endStroke(30, 30)
    e.setShape(Shape.RightTriangle) // commits the oval
    e.beginStroke(100, 100, 0)
    e.addPoint(139, 119)
    e.endStroke(139, 119)
    e.rotate(Rotation.Right)
    expect(e.getState()).toMatchObject({ width: W, height: H }) // the image is untouched
    expect(e.overlay().frame).toEqual({ x: 100, y: 100, w: 20, h: 40 })
  })

  it('gives gallery icons from the core geometry', () => {
    const [rect] = Engine.shapeOutline(Shape.Rectangle, 10, 10)
    expect(rect).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ])
    expect(Engine.shapeOutline(Shape.CalloutCloud, 16, 16)).toHaveLength(3) // the cloud and two bubbles
  })
})
