import init, { Brush, brush_sample, brush_thicknesses, Editor, Rotation, Shape, shape_outline, Tool } from '../../wasm/paint_wasm.js'
import type { Call, CallLog, Entry } from './callLog'
import { colorToRgba, fromBase64, hexToRgb, rgbaToColor, toBase64 } from '../pixels/codec'
import { History, type Step, type Swapped } from './history'
import type { Snapshot } from '../persistence/snapshotStore'

export { Brush, Rotation, Shape, Tool }

/** Which layer a pixel view shows. */
export type LayerName = 'image' | 'preview'

/** A changed area, in image pixels. */
export interface DirtyRect {
  x: number
  y: number
  w: number
  h: number
}

/** The document settings the toolbar shows and sets (saved with snapshots). */
export interface Settings {
  tool: Tool
  brush: Brush
  /** Color 1 and Color 2: `#rrggbb`, or `transparent`, which clears. */
  primary: string
  secondary: string
  /** Which color a palette click or a picker left-click sets: Color 1 or 2. */
  slot: 1 | 2
  lineThickness: number
  eraserThickness: number
  brushThickness: number
  /** Transparent selection: the secondary color doesn't cover what's below. */
  transparent: boolean
  /** The shape the shape tool draws, and its Outline and Fill menus (solid or none). */
  shape: Shape
  outline: boolean
  fill: boolean
}

/** Everything the UI observes, as one immutable object per change. */
export interface EngineState extends Settings {
  width: number
  height: number
  hasSelection: boolean
  canUndo: boolean
  canRedo: boolean
}

/** What to draw over the canvas for the active tool, in image coordinates. */
export interface Overlay {
  frame: { x: number; y: number; w: number; h: number } | null
  grips: boolean
  /** The size for the status bar (a selection or a line being drawn). */
  size: { w: number; h: number } | null
  /** A free-form outline being drawn. */
  outline: { x: number; y: number }[]
  /** Grips centered on points: an editable line's two ends. */
  handles: { x: number; y: number }[]
}

export interface EngineOptions {
  /** Records actions so a reload can replay the ones after the last snapshot. */
  log?: CallLog | null
  /** A saved document to restore before replaying the log. */
  snapshot?: Snapshot | null
}

export const DEFAULT_SETTINGS: Settings = {
  tool: Tool.Pencil,
  brush: Brush.Brush,
  primary: '#000000',
  secondary: '#ffffff',
  slot: 1,
  lineThickness: 1,
  eraserThickness: 8,
  brushThickness: 3,
  transparent: false,
  shape: Shape.Rectangle,
  outline: true,
  fill: false,
}

/**
 * Owns one WASM `Editor` (and through it one `Document`) and the undo
 * `History`, and exposes the actions the UI sends. Pixels stay in WASM
 * memory: the `Renderer` reads them through `layerImageData`, and React
 * never holds them.
 *
 * The engine also owns the document settings (tool, colors, sizes), since
 * tools change them too (the color picker). The UI reads them, with the
 * image size and the undo state, through `subscribe` / `getState`.
 *
 * Create with `Engine.create`; call `dispose` when done.
 */
export class Engine {
  /** The undo stacks. Rust hands over a patch per commit; see `drainPatches`. */
  readonly history = new History()
  /** True if `create` restored a snapshot (so a save can be incremental). */
  restored = false
  private settings: Settings = { ...DEFAULT_SETTINGS }
  /** Shift as last sent to the editor (not a document setting). */
  private shift = false
  private state: EngineState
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
    this.pushSettings(this.settings)
    this.state = this.buildState()
  }

  /**
   * Loads the WASM module (once per page) and creates an editor: at the
   * snapshot's size if there is one, else `width` × `height`. Then restores
   * the snapshot and replays the log entries newer than it. A replay that
   * ends inside a stroke (the page reloaded mid-stroke) cancels that stroke.
   */
  static async create(width: number, height: number, options: EngineOptions = {}): Promise<Engine> {
    const memory = await loadWasm()
    const log = options.log ?? null
    const snapshot = options.snapshot
    const size = snapshot ? snapshot.manifest : { width, height }
    const engine = new Engine(new Editor(size.width, size.height), memory, log)
    if (snapshot) engine.restoreSnapshot(snapshot)
    engine.replay(log?.load() ?? [])
    if (engine.editor.in_gesture()) engine.cancel()
    engine.refreshState()
    return engine
  }

  /** Brush sizes the Size menu offers for a brush style. */
  static brushSizes(brush: Brush): number[] {
    return Array.from(brush_thicknesses(brush))
  }

  /** An example stroke of a brush style in `hex`, as RGBA pixels of a white
   * `width` x `height` image (drawn by the core, for the brush picker). */
  static brushSample(brush: Brush, width: number, height: number, hex: string): Uint8ClampedArray<ArrayBuffer> {
    const [r, g, b] = hexToRgb(hex)
    return new Uint8ClampedArray(brush_sample(brush, width, height, r, g, b))
  }

  /** A shape's paths in a `width` x `height` box, for the gallery icons:
   * one array of points per path. */
  static shapeOutline(shape: Shape, width: number, height: number): { x: number; y: number }[][] {
    const flat = shape_outline(shape, width, height)
    const paths: { x: number; y: number }[][] = []
    let path: { x: number; y: number }[] = []
    for (let i = 0; i < flat.length; i += 2) {
      if (Number.isNaN(flat[i])) {
        paths.push(path)
        path = []
      } else {
        path.push({ x: flat[i], y: flat[i + 1] })
      }
    }
    return paths
  }

  get width(): number {
    return this.editor.width()
  }

  get height(): number {
    return this.editor.height()
  }

  // --- Settings -------------------------------------------------------------

  setTool(tool: Tool): void {
    this.run(['tool', tool])
  }

  setPrimaryColor(hex: string): void {
    this.run(['primary', ...colorToRgba(hex)])
  }

  setSecondaryColor(hex: string): void {
    this.run(['secondary', ...colorToRgba(hex)])
  }

  /** Sets the active color slot's color (a palette click). */
  setActiveColor(hex: string): void {
    if (this.settings.slot === 2) this.setSecondaryColor(hex)
    else this.setPrimaryColor(hex)
  }

  setColorSlot(slot: 1 | 2): void {
    this.run(['slot', slot])
  }

  /** Sets the size of the active tool (the Size menu). */
  setSize(size: number): void {
    switch (this.settings.tool) {
      case Tool.Eraser:
        this.run(['eraserThickness', size])
        break
      case Tool.Brush:
        this.run(['brushThickness', size])
        break
      default:
        this.run(['lineThickness', size])
    }
  }

  /** Selects a brush style, and with it the brush tool. */
  setBrush(brush: Brush): void {
    this.run(['brush', brush])
  }

  setTransparentSelection(on: boolean): void {
    this.run(['transparent', on])
  }

  /** Selects a shape in the Shapes gallery, and with it the shape tool. */
  setShape(shape: Shape): void {
    this.run(['shape', shape])
  }

  /** The Outline menu: solid or no outline. */
  setOutline(on: boolean): void {
    this.run(['outline', on])
  }

  /** The Fill menu: solid or no fill. */
  setFill(on: boolean): void {
    this.run(['fill', on])
  }

  /** Whether Shift is held (square shapes, 45° lines). Logged, not saved. */
  setShift(on: boolean): void {
    if (on !== this.shift) this.run(['shift', on])
  }

  /** Image pixels per screen pixel (1 / zoom), so selection grips keep their size. */
  setScreenScale(scale: number): void {
    this.run(['screenScale', scale])
  }

  // --- Gestures ---------------------------------------------------------------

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

  /** Lets the airbrush spray while the pointer is held still. */
  tick(): void {
    const { tool, brush } = this.settings
    if (tool === Tool.Brush && brush === Brush.Airbrush && this.editor.in_gesture()) {
      this.run(['tick'])
    }
  }

  cancel(): void {
    this.run(['cancel'])
  }

  /** Commits the active tool's pending work (a line, a moved selection). */
  settle(): void {
    this.run(['settle'])
  }

  undo(): void {
    this.run(['undo'])
  }

  redo(): void {
    this.run(['redo'])
  }

  // --- Selection and image commands -----------------------------------------

  selectAll(): void {
    this.run(['selectAll'])
  }

  deleteSelection(): void {
    this.run(['deleteSelection'])
  }

  crop(): void {
    this.run(['crop'])
  }

  /** Rotates or flips the selection if there is one, else the image. */
  rotate(rotation: Rotation): void {
    this.run(['rotate', rotation])
  }

  /**
   * The Resize and Skew dialog: resizes the selection if there is one, else
   * the image. Skew applies to the whole image only, as in MS Paint.
   */
  resizeAndSkew(width: number, height: number, horizontalSkew: number, verticalSkew: number): void {
    const hadSelection = this.editor.has_selection()
    const current = this.selectionOrImageSize()
    if (width !== current.w || height !== current.h) this.run(['resize', width, height])
    if (!hadSelection && (horizontalSkew !== 0 || verticalSkew !== 0)) {
      this.run(['skew', horizontalSkew, verticalSkew])
    }
  }

  /** The canvas grips: keeps the top-left, fills new area with white, or leaves it transparent if Color 2 is. */
  setCanvasSize(width: number, height: number): void {
    this.run(['canvasSize', Math.max(1, Math.round(width)), Math.max(1, Math.round(height))])
  }

  /** The selection's size, or the image's without one (the resize dialog's 100 %). */
  selectionOrImageSize(): { w: number; h: number } {
    const size = this.editor.selection_size()
    return size.length >= 2 ? { w: size[0], h: size[1] } : { w: this.width, h: this.height }
  }

  /** The selection's pixels (for the clipboard), or null without a selection. */
  copySelection(): { width: number; height: number; pixels: Uint8Array } | null {
    const size = this.editor.selection_size()
    if (size.length < 2) return null
    return { width: size[0], height: size[1], pixels: this.editor.copy_selection() }
  }

  /** Places pixels as a floating selection with its top-left at (x, y). */
  paste(x: number, y: number, width: number, height: number, pixels: Uint8Array): void {
    this.run(['paste', x, y, width, height, toBase64(pixels)])
  }

  /** Blends pixels (rendered text) into the image as one undo step. */
  stamp(x: number, y: number, width: number, height: number, pixels: Uint8Array): void {
    this.run(['stamp', x, y, width, height, toBase64(pixels)])
  }

  /** Replaces the document with an image (File > Open, File > New). */
  loadImage(width: number, height: number, pixels: Uint8Array): void {
    this.run(['load', width, height, toBase64(pixels)])
  }

  // --- UI state (for useSyncExternalStore; arrow functions keep `this`) ---

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  readonly getState = (): EngineState => this.state

  /** Calls `listener` after every action. Returns an unsubscribe function. */
  onAction(listener: () => void): () => void {
    this.actionListeners.add(listener)
    return () => this.actionListeners.delete(listener)
  }

  /** Changes whenever `overlay()` may have changed. */
  overlayVersion(): number {
    return this.editor.overlay_version()
  }

  overlay(): Overlay {
    const o = this.editor.overlay()
    const n = o[9]
    const outline = []
    for (let i = 0; i < n; i++) outline.push({ x: o[10 + i * 2], y: o[11 + i * 2] })
    const at = 10 + n * 2
    const handles = []
    for (let i = 0; i < o[at]; i++) handles.push({ x: o[at + 1 + i * 2], y: o[at + 2 + i * 2] })
    return {
      frame: o[0] ? { x: o[1], y: o[2], w: o[3], h: o[4] } : null,
      grips: o[5] === 1,
      size: o[6] ? { w: o[7], h: o[8] } : null,
      outline,
      handles,
    }
  }

  // --- For persistence -------------------------------------------------------

  /** The sequence number of the last action (0 before the first). */
  get seq(): number {
    return this.lastSeq
  }

  inGesture(): boolean {
    return this.editor.in_gesture()
  }

  /** True during a stroke or while the tool holds uncommitted work (an
   * editable shape or line, a moved selection). */
  hasPendingWork(): boolean {
    return this.editor.has_pending_work()
  }

  getSettings(): Settings {
    return this.settings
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

  /** The part of it where the image layer itself changed, or `null`. */
  takeImageDirty(): DirtyRect | null {
    return toRect(this.editor.take_image_dirty())
  }

  /**
   * A layer's pixels as `ImageData` backed directly by WASM memory (no copy).
   * Use it right away and never keep it: `memory.grow()` detaches the
   * underlying buffer, and a size change moves the layers.
   */
  layerImageData(layer: LayerName): ImageData {
    const ptr = layer === 'image' ? this.editor.image_ptr() : this.editor.preview_ptr()
    const view = new Uint8ClampedArray(this.memory.buffer, ptr, this.editor.byte_len())
    return new ImageData(view, this.width, this.height)
  }

  /**
   * The image's pixels in `rect` (inside the image) without what the work in
   * progress clears, or null while it clears nothing. The canvas shows these
   * instead of the image layer: a layer on top can't make a hole in it.
   */
  cutPixels({ x, y, w, h }: DirtyRect): Uint8Array | null {
    const pixels = this.editor.cut_image(x, y, w, h)
    return pixels.length > 0 ? pixels : null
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
    this.refreshState()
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
      if (w > 0 && h > 0 && pixels.length === w * h * 4) this.editor.write_image(x, y, w, h, pixels)
    }
    this.history.restore(steps, manifest)
    if (manifest.settings) {
      this.settings = { ...DEFAULT_SETTINGS, ...manifest.settings }
      this.pushSettings(this.settings)
    }
    this.lastSeq = manifest.seq
    this.restored = true
  }

  /** Pushes every setting into the editor (at creation and after a restore). */
  private pushSettings(s: Settings): void {
    const e = this.editor
    e.set_tool(s.tool)
    e.set_brush(s.brush)
    e.set_primary_color(...colorToRgba(s.primary))
    e.set_secondary_color(...colorToRgba(s.secondary))
    e.set_line_thickness(s.lineThickness)
    e.set_eraser_thickness(s.eraserThickness)
    e.set_brush_thickness(s.brushThickness)
    e.set_transparent_selection(s.transparent)
    e.set_shape(s.shape)
    e.set_shape_outline(s.outline)
    e.set_shape_fill(s.fill)
  }

  private apply(call: Call): void {
    const e = this.editor
    const set = (changes: Partial<Settings>) => (this.settings = { ...this.settings, ...changes })
    switch (call[0]) {
      case 'tool':
        e.set_tool(call[1])
        set({ tool: call[1] })
        break
      case 'primary':
        e.set_primary_color(call[1], call[2], call[3], call[4] ?? 255)
        set({ primary: rgbaToColor(call[1], call[2], call[3], call[4]) })
        break
      case 'secondary':
        e.set_secondary_color(call[1], call[2], call[3], call[4] ?? 255)
        set({ secondary: rgbaToColor(call[1], call[2], call[3], call[4]) })
        break
      case 'slot':
        set({ slot: call[1] })
        break
      case 'lineThickness':
        e.set_line_thickness(call[1])
        set({ lineThickness: call[1] })
        break
      case 'eraserThickness':
        e.set_eraser_thickness(call[1])
        set({ eraserThickness: call[1] })
        break
      case 'brushThickness':
        e.set_brush_thickness(call[1])
        set({ brushThickness: e.brush_thickness() })
        break
      case 'brush':
        // Selecting a brush also selects the brush tool and snaps the size.
        e.set_tool(Tool.Brush)
        e.set_brush(call[1])
        set({ tool: Tool.Brush, brush: call[1], brushThickness: e.brush_thickness() })
        break
      case 'transparent':
        e.set_transparent_selection(call[1])
        set({ transparent: call[1] })
        break
      case 'shape':
        // Choosing a shape also selects the shape tool (committing an
        // editable shape first).
        e.set_shape(call[1])
        e.set_tool(Tool.Shape)
        set({ tool: Tool.Shape, shape: call[1] })
        break
      case 'outline':
        e.set_shape_outline(call[1])
        set({ outline: call[1] })
        break
      case 'fill':
        e.set_shape_fill(call[1])
        set({ fill: call[1] })
        break
      case 'shift':
        e.set_shift(call[1])
        this.shift = call[1]
        break
      case 'screenScale':
        e.set_screen_scale(call[1])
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
      case 'tick':
        e.tick()
        break
      case 'cancel':
        e.cancel()
        break
      case 'settle':
        e.settle()
        break
      case 'undo':
      case 'redo': {
        // Commit pending work first, so the undo removes it.
        e.settle()
        this.drainPatches()
        const applyStep = (step: Step): Swapped => {
          // A whole-image patch hands back the current image, at its size.
          const back = step.whole ? { x: 0, y: 0, w: this.width, h: this.height } : step
          const pixels = e.apply_patch(step.x, step.y, step.w, step.h, step.whole ?? false, step.pixels)
          return { x: back.x, y: back.y, w: back.w, h: back.h, pixels }
        }
        if (call[0] === 'undo') this.history.undo(applyStep)
        else this.history.redo(applyStep)
        break
      }
      case 'selectAll':
        e.select_all()
        set({ tool: Tool.RectSelect })
        break
      case 'deleteSelection':
        e.delete_selection()
        break
      case 'crop':
        e.crop()
        break
      case 'rotate':
        e.rotate(call[1])
        break
      case 'resize':
        e.resize(call[1], call[2])
        break
      case 'skew':
        e.skew(call[1], call[2])
        break
      case 'canvasSize':
        e.set_canvas_size(call[1], call[2])
        break
      case 'paste':
        e.paste(call[1], call[2], call[3], call[4], fromBase64(call[5]))
        set({ tool: Tool.RectSelect })
        break
      case 'stamp':
        e.stamp(call[1], call[2], call[3], call[4], fromBase64(call[5]))
        break
      case 'load':
        e.load_image(call[1], call[2], fromBase64(call[3]))
        // A new document starts a new history.
        this.history.clear()
        break
    }
    this.drainPatches()
    this.applyPickedColors()
  }

  /** Moves the patches of new commits from Rust into the history. */
  private drainPatches(): void {
    for (let patch = this.editor.take_patch(); patch; patch = this.editor.take_patch()) {
      const step = { x: patch.x, y: patch.y, w: patch.w, h: patch.h, pixels: patch.pixels }
      this.history.push(patch.whole ? { ...step, whole: true } : step)
      patch.free()
    }
  }

  /**
   * The color picker reports picks as events. A right-click (button 2) or
   * a left-click with Color 2 active sets the secondary color. Picks happen
   * again on replay, so they need no log entries of their own.
   */
  private applyPickedColors(): void {
    const picked = this.editor.take_picked_colors()
    for (let i = 0; i + 4 < picked.length; i += 5) {
      const [r, g, b, a, button] = picked.subarray(i, i + 5)
      const color = rgbaToColor(r, g, b, a)
      if (button === 2 || this.settings.slot === 2) {
        this.editor.set_secondary_color(r, g, b, a)
        this.settings = { ...this.settings, secondary: color }
      } else {
        this.editor.set_primary_color(r, g, b, a)
        this.settings = { ...this.settings, primary: color }
      }
    }
  }

  private buildState(): EngineState {
    return {
      ...this.settings,
      width: this.editor.width(),
      height: this.editor.height(),
      hasSelection: this.editor.has_selection(),
      canUndo: this.history.canUndo,
      canRedo: this.history.canRedo,
    }
  }

  private refreshState(): void {
    const next = this.buildState()
    const prev = this.state
    const same = (Object.keys(next) as (keyof EngineState)[]).every((k) => next[k] === prev[k])
    if (same) return
    this.state = next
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

if (import.meta.hot) {
  // A Rust rebuild replaces paint_wasm.js, and Vite re-runs this module.
  // Components updated in place would then mix two engines, so reload the
  // page instead; the CallLog flushes on pagehide, and the new engine
  // restores the snapshot and replays the log.
  import.meta.hot.accept(() => location.reload())
}
