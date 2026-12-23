// window.paintForever on the real WASM core. Text, pasteImage and getImage
// need a real canvas, so they are checked in the browser instead.
import { afterEach, describe, expect, it } from 'vitest'
import { Engine, Tool } from '../../canvas/engine/engine'
import { createAgentApi, installAgentApi, parseColor } from '../agentApi'

const engines: Engine[] = []

async function setup(width = 200, height = 150) {
  const engine = await Engine.create(width, height)
  engines.push(engine)
  return { engine, pf: createAgentApi(engine) }
}

afterEach(() => {
  for (const e of engines.splice(0)) e.dispose()
})

const WHITE = [255, 255, 255, 255]
const BLACK = [0, 0, 0, 255]
const RED = [255, 0, 0, 255]
const BLUE = [0, 0, 255, 255]

function count(engine: Engine, color: number[]): number {
  const d = engine.copyImageRect(0, 0, engine.width, engine.height)
  let n = 0
  for (let i = 0; i < d.length; i += 4) if (d[i] === color[0] && d[i + 1] === color[1] && d[i + 2] === color[2] && d[i + 3] === color[3]) n++
  return n
}

describe('window.paintForever', () => {
  it('draws a pencil stroke and a line as one undo step each, and restores the tool', async () => {
    const { engine, pf } = await setup()
    engine.setTool(Tool.Fill)
    pf.pencil([[10, 10], [50, 10]])
    expect(pf.getPixel(30, 10)).toEqual(BLACK)
    pf.line(10, 40, 90, 40, { color: '#ff0000', size: 3 })
    expect(pf.getPixel(50, 40)).toEqual(RED)
    expect(pf.getPixel(50, 41)).toEqual(RED) // 3 px wide
    expect(pf.getState()).toMatchObject({ tool: 'fill', color1: '#ff0000', lineSize: 3 })

    pf.undo()
    expect(pf.getPixel(50, 40)).toEqual(WHITE)
    expect(pf.getPixel(30, 10)).toEqual(BLACK)
    pf.undo()
    expect(count(engine, WHITE)).toBe(200 * 150)
  })

  it('draws a committed shape with an outline and a fill', async () => {
    const { pf } = await setup()
    pf.shape('rectangle', 20, 20, 60, 40, { outline: 'red', fill: '#00f', size: 2 })
    expect(pf.getPixel(20, 20)).toEqual(RED) // outline corner, committed
    expect(pf.getPixel(79, 59)).toEqual(RED)
    expect(pf.getPixel(80, 60)).toEqual(WHITE) // the box is exactly 60 × 40
    expect(pf.getPixel(50, 40)).toEqual(BLUE)
    expect(pf.getState()).toMatchObject({ shape: 'rectangle', outline: true, fill: true, canUndo: true })
    pf.undo()
    expect(pf.getPixel(50, 40)).toEqual(WHITE)
  })

  it('accepts shape names in any case and spelling', async () => {
    const { pf } = await setup()
    pf.shape('Arrow_Right', 10, 10, 60, 30, { fill: '#ff0000', outline: false })
    pf.shape('star5', 100, 10, 40, 40)
    expect(pf.getPixel(40, 25)).toEqual(RED)
  })

  it('fills, erases, selects and deletes', async () => {
    const { engine, pf } = await setup()
    pf.shape('rectangle', 10, 10, 50, 50)
    pf.fill(30, 30, { color: '#0000ff' })
    expect(pf.getPixel(30, 30)).toEqual(BLUE)
    pf.eraser([[30, 30], [40, 30]], { size: 4 })
    expect(pf.getPixel(35, 30)).toEqual(WHITE)

    pf.select(100, 0, 100, 150)
    expect(pf.getState()).toMatchObject({ tool: 'rect-select', hasSelection: true })
    pf.selectAll()
    pf.deleteSelection()
    expect(count(engine, WHITE)).toBe(200 * 150)
  })

  it('draws brush strokes, airbrush included', async () => {
    const { engine, pf } = await setup()
    pf.brush([[20, 20], [120, 20]], { style: 'marker', color: '#ff0000', size: 8 })
    expect(count(engine, WHITE)).toBeLessThan(200 * 150)
    pf.brush([[20, 100], [120, 100]], { style: 'airbrush' })
    expect(pf.getState()).toMatchObject({ brush: 'airbrush', tool: 'pencil' })
  })

  it('rotates, resizes the canvas and starts a new image', async () => {
    const { engine, pf } = await setup(200, 100)
    pf.rotate('right')
    expect([engine.width, engine.height]).toEqual([100, 200])
    pf.rotate('180')
    pf.resizeCanvas(300, 250)
    expect(pf.getState()).toMatchObject({ width: 300, height: 250 })
    pf.newImage(50, 40)
    expect(pf.getState()).toMatchObject({ width: 50, height: 40, canUndo: false })
  })

  it('explains bad arguments', async () => {
    const { pf } = await setup()
    expect(() => pf.shape('blob', 0, 0, 10, 10)).toThrow(/unknown shape "blob"; use one of oval, rectangle/)
    expect(() => pf.pencil([])).toThrow(/non-empty array/)
    expect(() => pf.line(0, 0, Number.NaN, 5)).toThrow(/x1 must be a finite number/)
    expect(() => pf.line(0, 0, 5, 5, { color: 'not-a-color' })).toThrow(/color "not-a-color"/)
    expect(() => pf.getPixel(500, 0)).toThrow(/outside the 200 × 150 image/)
    expect(() => pf.shape('oval', 0, 0, 10, 10, { outline: false, fill: false })).toThrow(/both off/)
    expect(pf.getState().canUndo).toBe(false) // nothing was drawn
  })

  it('parses colors', () => {
    expect(parseColor('#FF8800', 't')).toBe('#ff8800')
    expect(parseColor('ff8800', 't')).toBe('#ff8800')
    expect(parseColor('#f80', 't')).toBe('#ff8800')
    expect(parseColor('Red', 't')).toBe('#ff0000')
    expect(parseColor('Transparent', 't')).toBe('transparent')
  })

  it('is installed on window and removed again', async () => {
    const { engine } = await setup()
    const remove = installAgentApi(engine)
    expect(window.paintForever?.version).toBe(1)
    remove()
    expect(window.paintForever).toBeUndefined()
  })

  it('help() returns a short built-in reference, with details per topic', async () => {
    const { pf } = await setup()
    const overview = pf.help()
    expect(overview).toContain('window.paintForever')
    for (const call of ['pencil(', 'brush(', 'shape(', 'text(', 'pasteImage(', 'getImage(', 'undo()']) expect(overview).toContain(call)
    expect(overview.length).toBeLessThan(2500)
    expect(pf.help('shape')).toContain('callout-cloud')
    expect(pf.help('Paste-Image')).toContain('keepSelected')
    expect(pf.help('line')).toBe(pf.help('shape'))
    expect(pf.help('nope')).toContain('No help topic "nope"')
  })
})
