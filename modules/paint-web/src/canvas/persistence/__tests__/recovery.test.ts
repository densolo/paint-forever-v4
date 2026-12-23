// Integration tests for reload recovery: the Engine on the real WASM core,
// the Autosaver, the IndexedDB store (fake-indexeddb) and the call-log tail
// (sessionStorage stand-in). A "reload" is a new CallLog + Engine created
// from what the store and the log hold.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CallLog } from '../../engine/callLog'
import { Engine, Shape, Tool } from '../../engine/engine'
import { pasteImage } from '../../../components/commands/commands'
import { Autosaver } from '../autosaver'
import { SnapshotStore, type SnapshotDelta } from '../snapshotStore'

const W = 600 // 3 x 2 tiles of 256
const H = 300

let store: SnapshotStore
let tabId: string
const cleanup: (() => void)[] = []

beforeEach(async () => {
  vi.spyOn(console, 'debug').mockImplementation(() => {})
  sessionStorage.clear()
  store ??= await SnapshotStore.open()
  tabId = crypto.randomUUID()
})

afterEach(() => {
  for (const fn of cleanup.splice(0)) fn()
  vi.restoreAllMocks()
})

/** Opens the tab the way EngineProvider does: snapshot + log tail. */
async function openTab(): Promise<{ engine: Engine; log: CallLog; saver: Autosaver }> {
  const log = new CallLog()
  const snapshot = await store.load(tabId)
  const engine = await Engine.create(W, H, { log, snapshot })
  const saver = new Autosaver(engine, store, tabId, log, { fullSave: !engine.restored })
  saver.start()
  cleanup.push(() => {
    saver.stop()
    engine.dispose()
  })
  return { engine, log, saver }
}

/** Ends the page: the log flushes (pagehide); nothing else is saved. */
function reload(log: CallLog): void {
  log.flush()
}

/** A 4 px pencil dot. */
function dab(e: Engine, x: number, y: number): void {
  e.setSize(4)
  e.beginStroke(x, y, 0)
  e.endStroke(x, y)
}

function image(e: Engine): Uint8Array {
  return e.copyImageRect(0, 0, e.width, e.height)
}

function undoState(e: Engine) {
  const { canUndo, canRedo } = e.getState()
  return { canUndo, canRedo }
}

function undoAll(e: Engine): void {
  while (undoState(e).canUndo) e.undo()
}

describe('reload recovery', () => {
  it('restores the drawing and both stacks from a save', async () => {
    const a = await openTab()
    dab(a.engine, 10, 10)
    dab(a.engine, 300, 150)
    dab(a.engine, 590, 290)
    a.engine.undo()
    await a.saver.saveNow()
    reload(a.log)

    const b = await openTab()
    expect(b.engine.restored).toBe(true)
    expect(image(b.engine)).toEqual(image(a.engine))
    expect(b.engine.history.layout()).toEqual(a.engine.history.layout())
    expect(undoState(b.engine)).toEqual({ canUndo: true, canRedo: true })

    // The restored history works: redo, then undo everything.
    b.engine.redo()
    expect([...b.engine.copyImageRect(590, 290, 1, 1)]).toEqual([0, 0, 0, 255])
    undoAll(b.engine)
    expect(image(b.engine).every((v) => v === 255)).toBe(true)
  })

  it('replays the actions after the last save', async () => {
    const a = await openTab()
    dab(a.engine, 10, 10)
    await a.saver.saveNow()
    dab(a.engine, 400, 200) // not saved yet: only in the log tail
    a.engine.undo()
    a.engine.undo()
    a.engine.redo()
    reload(a.log)

    const b = await openTab()
    expect(image(b.engine)).toEqual(image(a.engine))
    expect(b.engine.history.layout()).toEqual(a.engine.history.layout())
    expect(b.engine.seq).toBe(a.engine.seq)
  })

  it('restores from the log alone before the first save', async () => {
    const a = await openTab()
    a.saver.stop() // no save at all
    dab(a.engine, 10, 10)
    dab(a.engine, 20, 20)
    a.engine.undo()
    reload(a.log)

    const b = await openTab()
    expect(b.engine.restored).toBe(false)
    expect(image(b.engine)).toEqual(image(a.engine))
    expect(undoState(b.engine)).toEqual({ canUndo: true, canRedo: true })
  })

  it('drops a stroke cut off by the reload', async () => {
    const a = await openTab()
    dab(a.engine, 10, 10)
    await a.saver.saveNow()
    a.engine.setSize(4)
    a.engine.beginStroke(200, 100, 0)
    a.engine.addPoint(250, 100)
    reload(a.log)

    const b = await openTab()
    expect(b.engine.inGesture()).toBe(false)
    expect([...b.engine.copyImageRect(250, 100, 1, 1)]).toEqual([255, 255, 255, 255])
    expect([...b.engine.copyImageRect(10, 10, 1, 1)]).toEqual([0, 0, 0, 255])
    expect(b.engine.history.layout().undoIds).toHaveLength(1)
  })

  it('restoring twice from one loaded snapshot gives two working engines', async () => {
    // React's StrictMode does this in dev: the first engine is thrown away.
    const a = await openTab()
    dab(a.engine, 10, 10)
    dab(a.engine, 300, 150)
    await a.saver.saveNow()
    a.engine.undo() // in the log tail: both replays undo the same step
    reload(a.log)

    const snapshot = await store.load(tabId)
    const first = await Engine.create(W, H, { log: new CallLog(), snapshot })
    first.dispose()
    const second = await Engine.create(W, H, { log: new CallLog(), snapshot })
    cleanup.push(() => second.dispose())

    expect(image(second)).toEqual(image(a.engine))
    undoAll(second)
    expect(image(second).every((v) => v === 255)).toBe(true)
  })

  it('trims the log tail after a save', async () => {
    const a = await openTab()
    dab(a.engine, 10, 10)
    await a.saver.saveNow()
    expect(new CallLog().load()).toEqual([])
    dab(a.engine, 20, 20)
    a.log.flush()
    const seq = a.engine.seq
    // thickness, begin, end
    expect(new CallLog().load().map(([s]) => s)).toEqual([seq - 2, seq - 1, seq])
  })
})

describe('Autosaver', () => {
  /** Opens a tab and records the deltas it saves. */
  async function spiedTab() {
    const tab = await openTab()
    await tab.saver.saveNow() // the first, full save
    const saves: SnapshotDelta[] = []
    const save = store.save.bind(store)
    vi.spyOn(store, 'save').mockImplementation((id, delta) => {
      saves.push(delta)
      return save(id, delta)
    })
    return { ...tab, saves }
  }

  it('writes every tile on the first save', async () => {
    const tab = await openTab()
    await tab.saver.saveNow()
    const snapshot = await store.load(tabId)
    expect(snapshot?.tiles.size).toBe(6)
  })

  it('writes only the changed tiles and steps', async () => {
    const { engine, saver, saves } = await spiedTab()
    dab(engine, 10, 10) // tile 0
    await saver.saveNow()
    expect(saves).toHaveLength(1)
    expect(saves[0].tiles.map((t) => t.index)).toEqual([0])
    expect(saves[0].put.map((s) => s.id)).toEqual([1])

    engine.undo() // rewrites tile 0 and step 1 (its pixels are swapped)
    await saver.saveNow()
    expect(saves[1].tiles.map((t) => t.index)).toEqual([0])
    expect(saves[1].put.map((s) => s.id)).toEqual([1])
    expect(saves[1].manifest.redoIds).toEqual([1])
  })

  it('deletes steps dropped from the history', async () => {
    const { engine, saver, saves } = await spiedTab()
    dab(engine, 10, 10)
    engine.undo()
    await saver.saveNow()
    dab(engine, 20, 20) // clears redo: step 1 is gone
    await saver.saveNow()
    expect(saves[1].deleted).toEqual([1])
    const snapshot = await store.load(tabId)
    expect(snapshot?.steps.map((s) => s.id)).toEqual([2])
  })

  it('skips the save when nothing changed', async () => {
    const { engine, saver, saves } = await spiedTab()
    engine.settle() // an action that changes nothing
    await saver.saveNow()
    expect(saves).toHaveLength(0)
  })

  it('saves only the manifest when a setting changes', async () => {
    const { engine, saver, saves } = await spiedTab()
    engine.setSize(9)
    await saver.saveNow()
    expect(saves).toHaveLength(1)
    expect(saves[0]).toMatchObject({ tiles: [], put: [], deleted: [] })
    expect(saves[0].manifest.settings?.lineThickness).toBe(9)
  })

  it('restores the shape settings and an editable shape from the log', async () => {
    const a = await openTab()
    a.saver.stop()
    a.engine.setSecondaryColor('#ff0000')
    a.engine.setShape(Shape.Star5)
    a.engine.setFill(true)
    a.engine.setOutline(false)
    a.engine.beginStroke(10, 10, 0)
    a.engine.addPoint(90, 90)
    a.engine.endStroke(90, 90)
    reload(a.log)

    const b = await openTab()
    expect(b.engine.getState()).toMatchObject({ tool: Tool.Shape, shape: Shape.Star5, fill: true, outline: false })
    expect(b.engine.overlay().frame).toEqual({ x: 10, y: 10, w: 81, h: 81 })
    b.engine.settle()
    expect([...b.engine.copyImageRect(50, 50, 1, 1)]).toEqual([255, 0, 0, 255]) // filled with Color 2, committed
  })

  it('holds saves while a shape is editable, so the reload keeps it', async () => {
    const a = await spiedTab()
    dab(a.engine, 10, 10)
    a.engine.setShape(Shape.Rectangle)
    a.engine.beginStroke(100, 100, 0)
    a.engine.addPoint(200, 150)
    a.engine.endStroke(200, 150)
    await a.saver.saveNow()
    expect(a.saves).toHaveLength(0) // the rectangle is only in the preview
    reload(a.log)

    const b = await openTab()
    expect(b.engine.overlay().frame).toEqual({ x: 100, y: 100, w: 101, h: 51 })
    b.engine.settle()
    expect([...b.engine.copyImageRect(100, 100, 1, 1)]).toEqual([0, 0, 0, 255])
    expect([...b.engine.copyImageRect(10, 10, 1, 1)]).toEqual([0, 0, 0, 255])
  })

  it('never saves during a stroke', async () => {
    const { engine, saver, saves } = await spiedTab()
    dab(engine, 10, 10)
    engine.beginStroke(100, 100, 0)
    await saver.saveNow()
    expect(saves).toHaveLength(0)
    engine.endStroke(100, 100)
    await saver.saveNow()
    expect(saves).toHaveLength(1)
    expect(saves[0].put).toHaveLength(2)
  })

  it('saves on its own after the debounce', async () => {
    const { engine, saves } = await spiedTab()
    // Only the autosaver's timers: fake-indexeddb runs on setImmediate.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      dab(engine, 10, 10)
      await vi.advanceTimersByTimeAsync(500)
      expect(saves).toHaveLength(0)
      await vi.advanceTimersByTimeAsync(600)
      expect(saves).toHaveLength(1)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('SnapshotStore', () => {
  it('copies a tab (a duplicated tab) and keeps the copies independent', async () => {
    const a = await openTab()
    dab(a.engine, 10, 10)
    await a.saver.saveNow()

    const copyId = crypto.randomUUID()
    await store.copy(tabId, copyId)
    const copy = await store.load(copyId)
    const original = await store.load(tabId)
    expect(copy?.manifest.tabId).toBe(copyId)
    expect(copy?.tiles).toEqual(original?.tiles)
    expect(copy?.steps).toEqual(original?.steps)

    await store.delete(copyId)
    expect(await store.load(copyId)).toBeNull()
    expect(await store.load(tabId)).not.toBeNull()
  })

  it('cleans up only old records of tabs that are not open', async () => {
    const save = (id: string, savedAt: number) =>
      store.save(id, {
        manifest: { tabId: id, width: 1, height: 1, tileSize: 256, seq: 0, savedAt, undoIds: [], redoIds: [], nextId: 1 },
        tiles: [],
        put: [],
        deleted: [],
      })
    const day = 24 * 60 * 60 * 1000
    const [old, recent, openOld] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()]
    await save(old, Date.now() - 8 * day)
    await save(recent, Date.now() - day)
    await save(openOld, Date.now() - 8 * day)

    await store.cleanup(tabId, new Set([openOld]), 7 * day)
    expect(await store.load(old)).toBeNull()
    expect(await store.load(recent)).not.toBeNull()
    expect(await store.load(openOld)).not.toBeNull()
  })

  it('restores a changed image size, and its undo, from a save', async () => {
    const a = await openTab()
    dab(a.engine, 10, 10)
    a.engine.setCanvasSize(300, 700) // 2 x 3 tiles instead of 3 x 2
    dab(a.engine, 290, 690)
    await a.saver.saveNow()
    reload(a.log)

    const b = await openTab()
    expect(b.engine.getState()).toMatchObject({ width: 300, height: 700 })
    expect(image(b.engine)).toEqual(image(a.engine))
    b.engine.undo()
    b.engine.undo()
    expect(b.engine.getState()).toMatchObject({ width: W, height: H })
    expect([...b.engine.copyImageRect(10, 10, 1, 1)]).toEqual([0, 0, 0, 255])
  })

  it('restores the tool, colors and sizes', async () => {
    const a = await openTab()
    a.engine.setPrimaryColor('#ff8000')
    a.engine.setBrush(5) // Crayon
    a.engine.setColorSlot(2)
    await a.saver.saveNow()
    reload(a.log)

    const b = await openTab()
    const { tool, brush, primary, slot, brushThickness } = b.engine.getState()
    const before = a.engine.getState()
    expect({ tool, brush, primary, slot, brushThickness }).toEqual({
      tool: before.tool,
      brush: 5,
      primary: '#ff8000',
      slot: 2,
      brushThickness: before.brushThickness,
    })
  })

  it('rebuilds a composed picture (pastes, a grip resize, an arrow, text) from the log', async () => {
    const a = await openTab()
    a.saver.stop()
    const solid = (w: number, h: number, c: number[]) => {
      const pixels = new Uint8Array(w * h * 4)
      for (let i = 0; i < pixels.length; i += 4) pixels.set(c, i)
      return { width: w, height: h, pixels }
    }
    pasteImage(a.engine, solid(60, 40, [255, 0, 0, 255]))
    pasteImage(a.engine, solid(40, 20, [0, 255, 0, 255]), { x: 100, y: 10 })
    a.engine.beginStroke(143, 33, 0) // the second image's bottom-right grip
    a.engine.addPoint(163, 43)
    a.engine.endStroke(163, 43)
    a.engine.setShape(Shape.ArrowRight)
    a.engine.beginStroke(20, 80, 0)
    a.engine.addPoint(80, 120)
    a.engine.endStroke(80, 120)
    a.engine.stamp(110, 100, 2, 2, solid(2, 2, [0, 0, 255, 255]).pixels) // text ink
    const before = image(a.engine)
    reload(a.log)

    const b = await openTab()
    expect(image(b.engine)).toEqual(before)
    for (let i = 0; i < 4; i++) b.engine.undo()
    expect(image(b.engine).every((v) => v === 255)).toBe(true)
    expect(undoState(b.engine).canUndo).toBe(false)
  })

  it('replays pasted pixels from the log', async () => {
    const a = await openTab()
    a.saver.stop()
    const blue = new Uint8Array(3 * 3 * 4).map((_, i) => (i % 4 === 2 || i % 4 === 3 ? 255 : 0))
    a.engine.paste(1, 1, 3, 3, blue)
    a.engine.settle()
    reload(a.log)

    const b = await openTab()
    expect([...b.engine.copyImageRect(2, 2, 1, 1)]).toEqual([0, 0, 255, 255])
  })
})
