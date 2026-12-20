/**
 * The undo history: stacks of patches, a memory budget, and change tracking
 * for persistence.
 *
 * A step holds a rectangle and the pixels on the other side of a change.
 * Rust's `apply_patch` swaps them into the image and returns the pixels it
 * replaced, so after an undo the step holds what a redo needs, and back.
 */

export interface Step {
  /** Stable id, used as the persistence key. */
  id: number
  x: number
  y: number
  w: number
  h: number
  /** RGBA rows, `w * h * 4` bytes. Replaced (not mutated) on undo/redo. */
  pixels: Uint8Array
  /**
   * The step replaces the whole image, size included (crop, rotate, resize,
   * skew, canvas size). Then `x`, `y` are 0 and `w`, `h` the size it holds.
   */
  whole?: boolean
}

export type NewStep = Omit<Step, 'id'>

/** What `apply_patch` hands back: the other side of a step. */
export type Swapped = Pick<Step, 'x' | 'y' | 'w' | 'h' | 'pixels'>

/** What changed since the last `takeChanges`, for an incremental save. */
export interface HistoryChanges {
  /** Steps created or swapped since the last save. */
  put: Step[]
  /** Ids of steps dropped since the last save. */
  deleted: number[]
}

/** The stack layout, saved in the manifest. */
export interface HistoryLayout {
  undoIds: number[]
  redoIds: number[]
  nextId: number
}

export const DEFAULT_BUDGET_BYTES = 128 * 1024 * 1024

export class History {
  private undoStack: Step[] = []
  private redoStack: Step[] = []
  private bytes = 0
  private nextId = 1
  private readonly budget: number
  private readonly put = new Map<number, Step>()
  private readonly deleted = new Set<number>()
  private layoutChanged = false

  constructor(budget: number = DEFAULT_BUDGET_BYTES) {
    this.budget = budget
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0
  }

  /** Bytes of pixel data held by all steps, undo and redo. */
  get totalBytes(): number {
    return this.bytes
  }

  /**
   * Records a commit. Clears the redo stack, then drops the oldest steps
   * while over budget, always keeping the newest.
   */
  push(step: NewStep): Step {
    for (const dropped of this.redoStack) this.drop(dropped)
    this.redoStack = []
    const added: Step = { ...step, id: this.nextId++ }
    this.undoStack.push(added)
    this.bytes += added.pixels.length
    this.put.set(added.id, added)
    while (this.bytes > this.budget && this.undoStack.length > 1) {
      this.drop(this.undoStack.shift()!)
    }
    this.layoutChanged = true
    return added
  }

  /**
   * Undoes the newest step: `apply` swaps its pixels into the image and
   * returns what it replaced (for a whole-image step, with the old size). Returns false if there is nothing to undo.
   */
  undo(apply: (step: Step) => Swapped): boolean {
    return this.move(this.undoStack, this.redoStack, apply)
  }

  redo(apply: (step: Step) => Swapped): boolean {
    return this.move(this.redoStack, this.undoStack, apply)
  }

  /** Drops every step (a new document starts a new history). */
  clear(): void {
    for (const step of [...this.undoStack, ...this.redoStack]) this.drop(step)
    this.undoStack = []
    this.redoStack = []
    this.layoutChanged = true
  }

  layout(): HistoryLayout {
    return {
      undoIds: this.undoStack.map((s) => s.id),
      redoIds: this.redoStack.map((s) => s.id),
      nextId: this.nextId,
    }
  }

  hasChanges(): boolean {
    return this.layoutChanged || this.put.size > 0 || this.deleted.size > 0
  }

  /** Returns what changed since the last call, and forgets it. */
  takeChanges(): HistoryChanges {
    const changes = { put: [...this.put.values()], deleted: [...this.deleted] }
    this.put.clear()
    this.deleted.clear()
    this.layoutChanged = false
    return changes
  }

  /**
   * Rebuilds the history from a save. Records no changes. The steps are
   * copied, so the caller's objects are never changed (one loaded snapshot
   * may seed several engines, as React's StrictMode does in dev).
   */
  restore(steps: Step[], layout: HistoryLayout): void {
    const byId = new Map(steps.map((s) => [s.id, { ...s }]))
    const pick = (ids: number[]) => ids.flatMap((id) => byId.get(id) ?? [])
    this.undoStack = pick(layout.undoIds)
    this.redoStack = pick(layout.redoIds)
    this.bytes = [...this.undoStack, ...this.redoStack].reduce((n, s) => n + s.pixels.length, 0)
    this.nextId = layout.nextId
    this.put.clear()
    this.deleted.clear()
    this.layoutChanged = false
  }

  private move(from: Step[], to: Step[], apply: (step: Step) => Swapped): boolean {
    const step = from.pop()
    if (!step) return false
    const replaced = apply(step)
    this.bytes += replaced.pixels.length - step.pixels.length
    Object.assign(step, replaced)
    to.push(step)
    this.put.set(step.id, step)
    this.layoutChanged = true
    return true
  }

  private drop(step: Step): void {
    this.bytes -= step.pixels.length
    this.put.delete(step.id)
    this.deleted.add(step.id)
  }
}
