import init, { Editor, Tool } from '../wasm/paint_wasm.js'
import type { Call, CallLog, Entry } from './callLog'
import { History, type Step } from './history'
import type { Snapshot } from './persistence/snapshotStore'

export { Tool }

/** Undo/redo availability, for the UI. */
export interface HistoryState {
  canUndo: boolean
  canRedo: boolean
}

/** Which layer a pixel view shows. */
export type LayerName = 'image' | 'preview'

/** A changed area, in image pixels. */
export interface DirtyRect {
  x: number
  y: number
  w: number
  h: number
}

export interface EngineOptions {
  /** Records actions so a reload can replay the ones after the last snapshot. */
  log?: CallLog | null
  /** A saved document to restore before replaying the log. */
  snapshot?: Snapshot | null
}

/**
 * Owns one WASM `Editor` (and through it one `Document`) and the undo
 * `History`, and exposes the actions the UI sends. Pixels stay in WASM
 * memory: the `Renderer` reads them through `layerImageData`, and React
 * never holds them.
 *
 * Create with `Engine.create`; call `dispose` when done.
 */
export class Engine {
  /** The undo stacks. Rust hands over a patch per commit; see `drainPatches`. */
  readonly history = new History()
  /** True if `create` restored a snapshot (so a save can be incremental). */
  restored = false
  private historyState: HistoryState = { canUndo: false, canRedo: false }
  private readonly listeners = new Set<() => void>()
  private readonly actionListeners = new Set<() => void>()
  private disposed = false
  private lastSeq = 0
  private readonly editor: Editor
  private readonly memory: WebAssembly.Memory
  private readonly log: CallLog | null

  private constructor(editor: Editor, memory: WebAssembly.Memory, log: CallLog | null) {
    this.editor = editor
    this.memory = memory
    this.log = log
  }

  /**
   * Loads the WASM module (once per page) and creates an editor of the given
   * size. Then restores the snapshot, if one is given and fits, and replays
   * the log entries newer than it. A replay that ends inside a stroke (the
   * page reloaded mid-stroke) cancels that stroke.
   */
  static async create(width: number, height: number, options: EngineOptions = {}): Promise<Engine> {
    const memory = await loadWasm()
    const log = options.log ?? null
    const engine = new Engine(new Editor(width, height), memory, log)
    const snapshot = options.snapshot
    if (snapshot && snapshot.manifest.width === width && snapshot.manifest.height === height) {
      engine.restoreSnapshot(snapshot)
    }
    engine.replay(log?.load() ?? [])
    if (engine.editor.in_gesture()) engine.cancel()
    engine.refreshHistory()
    return engine
  }

  get width(): number {
    return this.editor.width()
  }

  get height(): number {
    return this.editor.height()
  }

  // --- Actions -----------------------------------------------------------

  setTool(tool: Tool): void {
    this.run(['tool', tool])
  }

  setPrimaryColor(hex: string): void {
    this.run(['primary', ...hexToRgb(hex)])
  }

  setSecondaryColor(hex: string): void {
    this.run(['secondary', ...hexToRgb(hex)])
  }

  setThickness(thickness: number): void {
    this.run(['thickness', thickness])
  }

  /** Starts a gesture. `button` is `PointerEvent.button`. */
  beginStroke(x: number, y: number, button: number): void {
    this.run(['begin', x, y, button])
  }

  addPoint(x: number, y: number): void {
    this.run(['point', x, y])
  }

  endStroke(x: number, y: number): void {
    this.run(['end', x, y])
  }

  cancel(): void {
    this.run(['cancel'])
  }

  undo(): void {
    this.run(['undo'])
  }

  redo(): void {
    this.run(['redo'])
  }

  // --- UI state (for useSyncExternalStore; arrow functions keep `this`) ---

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  readonly getHistory = (): HistoryState => this.historyState

  /** Calls `listener` after every action. Returns an unsubscribe function. */
  onAction(listener: () => void): () => void {
    this.actionListeners.add(listener)
    return () => this.actionListeners.delete(listener)
  }

  // --- For persistence -------------------------------------------------------

  /** The sequence number of the last action (0 before the first). */
  get seq(): number {
    return this.lastSeq
  }

  inGesture(): boolean {
    return this.editor.in_gesture()
  }

  /** The image area changed since the last call, or `null`. */
  takeImageChanges(): DirtyRect | null {
    return toRect(this.editor.take_image_changes())
  }

  /** A copy of an image rectangle, as tightly packed RGBA rows. */
  copyImageRect(x: number, y: number, w: number, h: number): Uint8Array {
    const src = new Uint8Array(this.memory.buffer, this.editor.image_ptr(), this.editor.byte_len())
    const out = new Uint8Array(w * h * 4)
    const stride = this.width * 4
    for (let row = 0; row < h; row++) {
      const start = (y + row) * stride + x * 4
      out.set(src.subarray(start, start + w * 4), row * w * 4)
    }
    return out
  }

  // --- For the renderer ------------------------------------------------------

  /** Bumped by every visible change. */
  version(): number {
    return this.editor.version()
  }

  /** The area changed since the last call, or `null` if nothing changed. */
  takeDirty(): DirtyRect | null {
    return toRect(this.editor.take_dirty())
  }

  /**
   * A layer's pixels as `ImageData` backed directly by WASM memory (no copy).
   * Use it right away and never keep it: `memory.grow()` detaches the
   * underlying buffer.
   */
  layerImageData(layer: LayerName): ImageData {
    const ptr = layer === 'image' ? this.editor.image_ptr() : this.editor.preview_ptr()
    const view = new Uint8ClampedArray(this.memory.buffer, ptr, this.editor.byte_len())
    return new ImageData(view, this.width, this.height)
  }

  // --- Lifetime --------------------------------------------------------------

  /** Stops accepting actions, flushes the log and frees the WASM editor. */
  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.log?.dispose()
    this.listeners.clear()
    this.actionListeners.clear()
    this.editor.free()
  }

  // --- Internals ---------------------------------------------------------------

  /** Every action goes through here: apply, record, update the UI state. */
  private run(call: Call): void {
    if (this.disposed) return
    this.apply(call)
    this.lastSeq += 1
    this.log?.record(this.lastSeq, call)
    this.refreshHistory()
    for (const listener of this.actionListeners) listener()
  }

  private replay(entries: Entry[]): void {
    // Without a snapshot, only a tail that starts at the first action is complete.
    if (this.lastSeq === 0 && entries.length > 0 && entries[0][0] !== 1) {
      this.log?.clear()
      return
    }
    for (const [seq, call] of entries) {
      if (seq <= this.lastSeq) continue
      this.apply(call)
      this.lastSeq = seq
    }
  }

  private restoreSnapshot({ manifest, tiles, steps }: Snapshot): void {
    const columns = Math.ceil(manifest.width / manifest.tileSize)
    for (const [index, pixels] of tiles) {
      const x = (index % columns) * manifest.tileSize
      const y = Math.floor(index / columns) * manifest.tileSize
      const w = Math.min(manifest.tileSize, manifest.width - x)
      const h = Math.min(manifest.tileSize, manifest.height - y)
      this.editor.write_image(x, y, w, h, pixels)
    }
    this.history.restore(steps, manifest)
    this.lastSeq = manifest.seq
    this.restored = true
  }

  private apply(call: Call): void {
    const e = this.editor
    switch (call[0]) {
      case 'tool':
        e.set_tool(call[1])
        break
      case 'primary':
        e.set_primary_color(call[1], call[2], call[3])
        break
      case 'secondary':
        e.set_secondary_color(call[1], call[2], call[3])
        break
      case 'thickness':
        e.set_thickness(call[1])
        break
      case 'begin':
        e.begin_stroke(call[1], call[2], call[3])
        break
      case 'point':
        e.add_point(call[1], call[2])
        break
      case 'end':
        e.end_stroke(call[1], call[2])
        break
      case 'cancel':
        e.cancel()
        break
      case 'undo':
      case 'redo': {
        // Commit pending work first, so the undo removes it.
        e.settle()
        this.drainPatches()
        const applyStep = (step: Step) => e.apply_patch(step.x, step.y, step.w, step.h, step.pixels)
        if (call[0] === 'undo') this.history.undo(applyStep)
        else this.history.redo(applyStep)
        break
      }
    }
    this.drainPatches()
  }

  /** Moves the patches of new commits from Rust into the history. */
  private drainPatches(): void {
    for (let patch = this.editor.take_patch(); patch; patch = this.editor.take_patch()) {
      this.history.push({ x: patch.x, y: patch.y, w: patch.w, h: patch.h, pixels: patch.pixels })
      patch.free()
    }
  }

  private refreshHistory(): void {
    const { canUndo, canRedo } = this.history
    if (canUndo === this.historyState.canUndo && canRedo === this.historyState.canRedo) return
    this.historyState = { canUndo, canRedo }
    for (const listener of this.listeners) listener()
  }
}

function toRect([x, y, w, h]: Int32Array | number[]): DirtyRect | null {
  return w > 0 && h > 0 ? { x, y, w, h } : null
}

// The WASM module is one per page. Two concurrent init() calls (StrictMode
// creates two engines) would instantiate it twice, so all engines share one
// load.
let wasmLoad: Promise<WebAssembly.Memory> | null = null

function loadWasm(): Promise<WebAssembly.Memory> {
  wasmLoad ??= init().then((output) => output.memory)
  return wasmLoad
}

function hexToRgb(hex: string): [number, number, number] {
  const value = parseInt(hex.slice(1), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

if (import.meta.hot) {
  // A Rust rebuild replaces paint_wasm.js, and Vite re-runs this module.
  // Components updated in place would then mix two engines, so reload the
  // page instead; the CallLog flushes on pagehide, and the new engine
  // restores the snapshot and replays the log.
  import.meta.hot.accept(() => location.reload())
}
