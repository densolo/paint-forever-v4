import init, { Editor, Tool } from '../wasm/paint_wasm.js'
import type { Call, CallLog } from './callLog'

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

/**
 * Owns one WASM `Editor` (and through it one `Document`) and exposes the
 * actions the UI sends. Pixels stay in WASM memory: the `Renderer` reads
 * them through `layerImageData`, and React never holds them.
 *
 * Create with `Engine.create`; call `dispose` when done.
 */
export class Engine {
  private history: HistoryState = { canUndo: false, canRedo: false }
  private readonly listeners = new Set<() => void>()
  private disposed = false
  private readonly editor: Editor
  private readonly memory: WebAssembly.Memory
  private readonly log: CallLog | null

  private constructor(editor: Editor, memory: WebAssembly.Memory, log: CallLog | null) {
    this.editor = editor
    this.memory = memory
    this.log = log
  }

  /**
   * Loads the WASM module (once per page), creates an editor of the given
   * size, and replays the log's stored calls, if a log is given.
   */
  static async create(width: number, height: number, log: CallLog | null = null): Promise<Engine> {
    const memory = await loadWasm()
    const engine = new Engine(new Editor(width, height), memory, log)
    for (const call of log?.load() ?? []) engine.apply(call)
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

  readonly getHistory = (): HistoryState => this.history

  // --- For the renderer ------------------------------------------------------

  /** Bumped by every visible change. */
  version(): number {
    return this.editor.version()
  }

  /** The area changed since the last call, or `null` if nothing changed. */
  takeDirty(): DirtyRect | null {
    const [x, y, w, h] = this.editor.take_dirty()
    return w > 0 && h > 0 ? { x, y, w, h } : null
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
    this.editor.free()
  }

  // --- Internals ---------------------------------------------------------------

  /** Every action goes through here: apply, record, update the UI state. */
  private run(call: Call): void {
    if (this.disposed) return
    this.apply(call)
    this.log?.record(call)
    this.refreshHistory()
  }

  private apply(call: Call): void {
    const e = this.editor
    switch (call[0]) {
      case 'tool':
        return e.set_tool(call[1])
      case 'primary':
        return e.set_primary_color(call[1], call[2], call[3])
      case 'secondary':
        return e.set_secondary_color(call[1], call[2], call[3])
      case 'thickness':
        return e.set_thickness(call[1])
      case 'begin':
        return e.begin_stroke(call[1], call[2], call[3])
      case 'point':
        return e.add_point(call[1], call[2])
      case 'end':
        return e.end_stroke(call[1], call[2])
      case 'cancel':
        return e.cancel()
      case 'undo':
        e.undo()
        return
      case 'redo':
        e.redo()
        return
    }
  }

  private refreshHistory(): void {
    const canUndo = this.editor.can_undo()
    const canRedo = this.editor.can_redo()
    if (canUndo === this.history.canUndo && canRedo === this.history.canRedo) return
    this.history = { canUndo, canRedo }
    for (const listener of this.listeners) listener()
  }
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
  // page instead; the CallLog flushes on pagehide and the new engine
  // replays it.
  import.meta.hot.accept(() => location.reload())
}
