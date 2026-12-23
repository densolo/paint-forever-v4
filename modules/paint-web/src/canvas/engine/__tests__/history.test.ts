import { describe, expect, it } from 'vitest'
import { History, type NewStep, type Step, type Swapped } from '../history'

/** A step of `w * h` pixels, every byte set to `fill`. */
function step(fill: number, w = 2, h = 2): NewStep {
  return { x: 0, y: 0, w, h, pixels: new Uint8Array(w * h * 4).fill(fill) }
}

/**
 * A fake image: one value per step region. `apply` swaps the step's fill
 * value with the image's, like Rust's `apply_patch`.
 */
function fakeImage(initial: number) {
  let value = initial
  return {
    get value() {
      return value
    },
    set(v: number) {
      value = v
    },
    apply(s: Step): Swapped {
      const replaced = new Uint8Array(s.pixels.length).fill(value)
      value = s.pixels[0]
      return { x: s.x, y: s.y, w: s.w, h: s.h, pixels: replaced }
    },
  }
}

describe('History', () => {
  it('undoes and redoes in order', () => {
    const image = fakeImage(0)
    const h = new History()
    // Commit 1 turns the image from 0 to 1, commit 2 from 1 to 2.
    h.push(step(0))
    image.set(1)
    h.push(step(1))
    image.set(2)

    expect(h.undo((s) => image.apply(s))).toBe(true)
    expect(image.value).toBe(1)
    expect(h.undo((s) => image.apply(s))).toBe(true)
    expect(image.value).toBe(0)
    expect(h.undo((s) => image.apply(s))).toBe(false)
    expect(h.canUndo).toBe(false)

    expect(h.redo((s) => image.apply(s))).toBe(true)
    expect(h.redo((s) => image.apply(s))).toBe(true)
    expect(image.value).toBe(2)
    expect(h.canRedo).toBe(false)
  })

  it('clears redo when a new step arrives', () => {
    const image = fakeImage(0)
    const h = new History()
    h.push(step(0))
    image.set(1)
    h.undo((s) => image.apply(s))
    expect(h.canRedo).toBe(true)
    h.push(step(0))
    expect(h.canRedo).toBe(false)
    expect(h.totalBytes).toBe(16)
  })

  it('drops the oldest steps over budget and keeps the newest', () => {
    const h = new History(32) // two 2x2 steps
    h.push(step(1))
    h.push(step(2))
    h.push(step(3))
    expect(h.layout().undoIds).toEqual([2, 3])
    expect(h.totalBytes).toBe(32)

    h.push(step(4, 4, 4)) // 64 bytes, alone over budget, still kept
    expect(h.layout().undoIds).toEqual([4])
  })

  it('tracks changes for incremental saves', () => {
    const image = fakeImage(0)
    const h = new History(32)
    expect(h.hasChanges()).toBe(false)

    h.push(step(0))
    h.push(step(1))
    let changes = h.takeChanges()
    expect(changes.put.map((s) => s.id)).toEqual([1, 2])
    expect(changes.deleted).toEqual([])
    expect(h.hasChanges()).toBe(false)

    // An undo rewrites only the swapped step.
    h.undo((s) => image.apply(s))
    changes = h.takeChanges()
    expect(changes.put.map((s) => s.id)).toEqual([2])

    // New steps clear redo (step 2) and evict the oldest (step 1); both
    // new steps (3 and 4) are unsaved.
    h.push(step(5))
    h.push(step(6))
    changes = h.takeChanges()
    expect(changes.deleted.sort()).toEqual([1, 2])
    expect(changes.put.map((s) => s.id)).toEqual([3, 4])
    expect(h.layout()).toEqual({ undoIds: [3, 4], redoIds: [], nextId: 5 })
  })

  it('restores from a save without recording changes', () => {
    const image = fakeImage(2)
    const saved: Step[] = [
      { id: 7, ...step(0) },
      { id: 8, ...step(1) },
      { id: 9, ...step(3) },
    ]
    const h = new History()
    h.restore(saved, { undoIds: [7, 8], redoIds: [9], nextId: 10 })
    expect(h.hasChanges()).toBe(false)
    expect(h.canUndo && h.canRedo).toBe(true)
    expect(h.totalBytes).toBe(48)

    h.undo((s) => image.apply(s))
    expect(image.value).toBe(1)
    expect(h.push(step(0)).id).toBe(10)
  })

  it('never changes the steps it restores from', () => {
    const saved: Step[] = [{ id: 1, ...step(0) }]
    const layout = { undoIds: [1], redoIds: [], nextId: 2 }
    const first = new History()
    first.restore(saved, layout)
    first.undo((s) => fakeImage(1).apply(s))
    expect(saved[0].pixels[0]).toBe(0)

    // A second history from the same save starts from the saved state.
    const image = fakeImage(1)
    const second = new History()
    second.restore(saved, layout)
    second.undo((s) => image.apply(s))
    expect(image.value).toBe(0)
  })

  it('whole-image steps swap their size too', () => {
    const h = new History()
    h.push({ x: 0, y: 0, w: 4, h: 2, pixels: new Uint8Array(32), whole: true })
    // Undo hands back the current image, 2 x 2.
    h.undo(() => ({ x: 0, y: 0, w: 2, h: 2, pixels: new Uint8Array(16) }))
    expect(h.totalBytes).toBe(16)
    let seen: Step | null = null
    h.redo((s) => {
      seen = { ...s }
      return { x: 0, y: 0, w: 4, h: 2, pixels: new Uint8Array(32) }
    })
    expect(seen).toMatchObject({ w: 2, h: 2, whole: true })
    expect(h.totalBytes).toBe(32)
  })
})
