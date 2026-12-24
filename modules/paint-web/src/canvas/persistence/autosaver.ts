import type { CallLog } from '../engine/callLog'
import type { Engine } from '../engine/engine'
import type { Step } from '../engine/history'
import { currentFile, onFileChange } from './currentFile'
import type { SnapshotStore } from './snapshotStore'
import { allTiles, TILE_SIZE, tileAt, tilesTouching } from './tiles'

export interface AutosaverOptions {
  /** Save this long after the last change. */
  debounceMs?: number
  /** During continuous editing, save at least this often. */
  maxDelayMs?: number
  /** Write every tile on the first save (no snapshot was restored). */
  fullSave?: boolean
}

const GESTURE_RETRY_MS = 250

/**
 * Saves the engine's document to IndexedDB incrementally: only the image
 * tiles and undo steps changed since the previous save.
 *
 * Saves run 1 s after the last change, at most every 5 s during continuous
 * editing, and right away when the page is hidden; never during a stroke.
 * After a save commits, the call-log tail is trimmed up to it.
 */
export class Autosaver {
  private readonly engine: Engine
  private readonly store: SnapshotStore
  private readonly tabId: string
  private readonly log: CallLog
  private readonly debounceMs: number
  private readonly maxDelayMs: number

  // Changes waiting for a save; kept across a failed save.
  private readonly pendingTiles = new Set<number>()
  private readonly pendingPut = new Map<number, Step>()
  private readonly pendingDeleted = new Set<number>()
  private pendingLayout = false
  /** The size and settings of the last save, to notice changes. */
  private savedWidth: number
  private savedHeight: number
  private savedSettings: unknown

  private replaceTiles = false
  private timer: ReturnType<typeof setTimeout> | null = null
  private firstChangeAt: number | null = null
  private saving: Promise<void> | null = null
  private unsubscribe: (() => void) | null = null
  private stopWatchingFile: (() => void) | null = null
  private stopped = false
  private readonly onVisibility = () => {
    if (document.visibilityState === 'hidden') void this.saveNow()
  }

  constructor(engine: Engine, store: SnapshotStore, tabId: string, log: CallLog, options: AutosaverOptions = {}) {
    this.engine = engine
    this.store = store
    this.tabId = tabId
    this.log = log
    this.debounceMs = options.debounceMs ?? 1000
    this.maxDelayMs = options.maxDelayMs ?? 5000
    this.savedWidth = engine.width
    this.savedHeight = engine.height
    this.savedSettings = engine.getSettings()
    if (options.fullSave) {
      for (const tile of allTiles(engine.width, engine.height)) this.pendingTiles.add(tile.index)
      this.pendingLayout = true
    }
  }

  start(): void {
    this.unsubscribe = this.engine.onAction(() => this.changed())
    this.stopWatchingFile = onFileChange(() => {
      this.pendingLayout = true
      this.changed()
    })
    document.addEventListener('visibilitychange', this.onVisibility)
    if (this.pendingTiles.size > 0) this.changed()
  }

  stop(): void {
    this.stopped = true
    this.unsubscribe?.()
    this.stopWatchingFile?.()
    document.removeEventListener('visibilitychange', this.onVisibility)
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }

  /** Stops, and waits for a save already running. */
  async finish(): Promise<void> {
    this.stop()
    await this.saving
  }

  /** Saves now if anything changed and no stroke is in progress. */
  async saveNow(): Promise<void> {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    if (this.stopped) return
    if (this.saving) {
      // One save at a time; run again after it, to catch what came meanwhile.
      await this.saving
      return this.saveNow()
    }
    // Never mid-stroke, and never while the tool holds work the image
    // doesn't show yet: the save would trim the log entries that recreate
    // it. The log keeps everything until the work is committed.
    if (this.engine.hasPendingWork()) {
      this.schedule(GESTURE_RETRY_MS)
      return
    }
    this.collect()
    if (this.pendingTiles.size === 0 && this.pendingPut.size === 0 && this.pendingDeleted.size === 0 && !this.pendingLayout) {
      this.firstChangeAt = null
      return
    }
    this.saving = this.write().finally(() => (this.saving = null))
    return this.saving
  }

  private changed(): void {
    const now = performance.now()
    this.firstChangeAt ??= now
    const overdue = now - this.firstChangeAt >= this.maxDelayMs
    this.schedule(overdue ? 0 : this.debounceMs)
  }

  private schedule(delay: number): void {
    if (this.stopped) return
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.saveNow(), delay)
  }

  /** Moves the engine's tracked changes into the pending sets. */
  private collect(): void {
    const changed = this.engine.takeImageChanges()
    const { width, height } = this.engine
    if (width !== this.savedWidth || height !== this.savedHeight) {
      // A new size moves every tile: rewrite them all.
      this.replaceTiles = true
      this.pendingTiles.clear()
      for (const tile of allTiles(width, height)) this.pendingTiles.add(tile.index)
      this.pendingLayout = true
    } else if (changed) {
      for (const index of tilesTouching(changed, this.engine.width, this.engine.height)) this.pendingTiles.add(index)
    }
    if (this.engine.getSettings() !== this.savedSettings) this.pendingLayout = true
    const history = this.engine.history
    if (history.hasChanges()) {
      const { put, deleted } = history.takeChanges()
      for (const step of put) {
        this.pendingPut.set(step.id, step)
        this.pendingDeleted.delete(step.id)
      }
      for (const id of deleted) {
        this.pendingPut.delete(id)
        this.pendingDeleted.add(id)
      }
      this.pendingLayout = true
    }
  }

  private async write(): Promise<void> {
    const started = performance.now()
    const { width, height } = this.engine
    const tiles = [...this.pendingTiles].map((index) => {
      const t = tileAt(index, width, height)
      return { index, pixels: this.engine.copyImageRect(t.x, t.y, t.w, t.h) }
    })
    const put = [...this.pendingPut.values()]
    const deleted = [...this.pendingDeleted]
    const seq = this.engine.seq
    const settings = this.engine.getSettings()
    const replaceTiles = this.replaceTiles
    const manifest = {
      tabId: this.tabId,
      width,
      height,
      tileSize: TILE_SIZE,
      seq,
      savedAt: Date.now(),
      settings,
      file: currentFile(),
      ...this.engine.history.layout(),
    }
    this.replaceTiles = false
    this.savedWidth = width
    this.savedHeight = height
    this.savedSettings = settings
    this.pendingTiles.clear()
    this.pendingPut.clear()
    this.pendingDeleted.clear()
    this.pendingLayout = false
    this.firstChangeAt = null

    try {
      await this.store.save(this.tabId, { manifest, tiles, put, deleted, replaceTiles })
      this.log.trim(seq)
      if (import.meta.env.DEV) {
        const bytes = tiles.reduce((n, t) => n + t.pixels.length, 0) + put.reduce((n, s) => n + s.pixels.length, 0)
        const ms = (performance.now() - started).toFixed(1)
        console.debug(`[autosave] ${tiles.length} tiles, ${put.length} steps, ${bytes} bytes, ${ms} ms`)
      }
    } catch (error) {
      // Keep the changes for the next attempt (newer pending entries win).
      for (const t of tiles) this.pendingTiles.add(t.index)
      this.replaceTiles ||= replaceTiles
      for (const s of put) if (!this.pendingDeleted.has(s.id) && !this.pendingPut.has(s.id)) this.pendingPut.set(s.id, s)
      for (const id of deleted) if (!this.pendingPut.has(id)) this.pendingDeleted.add(id)
      this.pendingLayout = true
      console.warn('[autosave] save failed; will retry', error)
      this.schedule(this.debounceMs)
    }
  }
}
