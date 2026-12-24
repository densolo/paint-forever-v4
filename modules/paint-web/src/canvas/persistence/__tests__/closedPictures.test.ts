import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CallLog } from '../../engine/callLog'
import { Engine } from '../../engine/engine'
import { Autosaver } from '../autosaver'
import { closedPictures, loadThumbnail, makeThumbnail } from '../closedPictures'
import { isUnsaved, lastStep, setCurrentFile } from '../currentFile'
import { SnapshotStore } from '../snapshotStore'

/** One tile of `w` x `h` pixels, each `color(x, y)`. */
function tile(w: number, h: number, color: (x: number, y: number) => number[]): Map<number, Uint8Array> {
  const data = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(color(x, y), (y * w + x) * 4)
  return new Map([[0, data]])
}

const WHITE = [255, 255, 255, 255]
const size = (width: number, height: number) => ({ width, height, tileSize: 256 })

describe('thumbnails', () => {
  it('fit the limit and keep the shape', () => {
    const t = makeThumbnail(size(200, 100), tile(200, 100, () => [255, 0, 0, 255]), 50)!
    expect([t.width, t.height]).toEqual([50, 25])
    expect([...t.pixels.slice(0, 4)]).toEqual([255, 0, 0, 255])
  })

  it('never enlarge a small picture', () => {
    const t = makeThumbnail(size(10, 6), tile(10, 6, () => [0, 0, 0, 255]), 50)!
    expect([t.width, t.height]).toEqual([10, 6])
  })

  it('keep thin lines visible', () => {
    const t = makeThumbnail(size(100, 100), tile(100, 100, (x) => (x === 53 ? [0, 0, 0, 255] : WHITE)), 10)!
    expect(t.pixels[5 * 4]).toBeLessThan(240)
    expect(t.pixels[0]).toBe(255)
  })

  it('put every tile in its place', () => {
    const tiles = new Map([
      [0, tile(256, 10, () => WHITE).get(0)!],
      [1, tile(44, 10, () => [0, 0, 255, 255]).get(0)!],
    ])
    const t = makeThumbnail(size(300, 10), tiles, 300)!
    expect([...t.pixels.slice(255 * 4, 257 * 4)]).toEqual([...WHITE, 0, 0, 255, 255])
  })

  it('are left out for blank pictures, white or transparent', () => {
    expect(makeThumbnail(size(20, 20), tile(20, 20, () => WHITE))).toBeNull()
    expect(makeThumbnail(size(20, 20), tile(20, 20, () => [0, 0, 0, 0]))).toBeNull()
  })
})

describe('closed pictures', () => {
  let store: SnapshotStore
  const cleanup: (() => void)[] = []

  beforeEach(async () => {
    vi.spyOn(console, 'debug').mockImplementation(() => {})
    sessionStorage.clear()
    store ??= await SnapshotStore.open()
    for (const m of await store.manifests()) await store.delete(m.tabId)
  })
  afterEach(() => {
    for (const fn of cleanup.splice(0)) fn()
    vi.restoreAllMocks()
  })

  async function open(tabId: string) {
    const log = new CallLog(`log-${tabId}`)
    const engine = await Engine.create(300, 40, { log, snapshot: null })
    const saver = new Autosaver(engine, store, tabId, log, { fullSave: true })
    saver.start()
    cleanup.push(() => (saver.stop(), engine.dispose()))
    return { engine, saver }
  }

  it('are the saved ones no page shows, the latest first, with a thumbnail and a name', async () => {
    const now = vi.spyOn(Date, 'now')
    for (const [i, id] of ['old', 'new', 'open'].entries()) {
      now.mockReturnValue(1000 + i)
      const { engine, saver } = await open(id)
      engine.beginStroke(10, 10, 0)
      engine.endStroke(280, 10)
      setCurrentFile(id === 'new' ? { base: 'cat', format: 'jpeg' } : null)
      await saver.saveNow()
      saver.stop()
    }
    const list = await closedPictures(store, new Set(['open']))
    expect(list.map((m) => m.tabId)).toEqual(['new', 'old'])
    expect(list.map((m) => m.file)).toEqual([{ base: 'cat', format: 'jpeg' }, null])
    expect(await loadThumbnail(store, list[0])).toMatchObject({ width: 300, height: 40 })
  })

  it('are left out once saved to a file, until they change again', async () => {
    const { engine, saver } = await open('saved')
    const draw = (y: number) => (engine.beginStroke(10, y, 0), engine.endStroke(200, y))
    draw(10)
    setCurrentFile({ base: 'cat', format: 'png', step: lastStep(engine.history.layout()) })
    await saver.saveNow()
    expect(await closedPictures(store, new Set())).toEqual([])

    draw(20)
    expect(isUnsaved(engine.history.layout(), { base: 'cat', format: 'png', step: 1 })).toBe(true)
    await saver.saveNow()
    expect(await closedPictures(store, new Set())).toHaveLength(1)

    engine.undo()
    await saver.saveNow()
    expect(await closedPictures(store, new Set())).toEqual([])
  })

  it('get a new file name saved without any drawing', async () => {
    const { saver } = await open('named')
    await saver.saveNow()
    setCurrentFile({ base: 'dog', format: 'png' })
    await saver.saveNow()
    expect((await store.manifests())[0].file).toEqual({ base: 'dog', format: 'png' })
  })
})
