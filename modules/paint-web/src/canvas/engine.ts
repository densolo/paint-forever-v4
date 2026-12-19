import init, { Editor, Tool } from '../wasm/paint_wasm.js'

export { Tool }

// Every call into the editor is recorded so that a dev reload (a Rust
// rebuild replaces the WASM module and wipes its memory) can replay it and
// rebuild the drawing, undo history included. Dev convenience only; a PNG
// snapshot can replace it once open/save exists.
type Call =
  | ['tool', Tool]
  | ['primary', number, number, number]
  | ['secondary', number, number, number]
  | ['thickness', number]
  | ['begin', number, number, number]
  | ['point', number, number]
  | ['end', number, number]
  | ['cancel']
  | ['undo']
  | ['redo']

const STORAGE_KEY = 'paint-forever:call-log'
const PERSIST_DEBOUNCE_MS = 300

let editor: Editor | null = null
let memory: WebAssembly.Memory | null = null
let callLog: Call[] = []
let persistTimer: ReturnType<typeof setTimeout> | null = null
let initPromise: Promise<void> | null = null

// React StrictMode double-invokes effects in dev, which would otherwise race
// two concurrent init() calls. Caching the in-flight promise makes
// initEngine idempotent.
export function initEngine(width: number, height: number): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      const output = await init()
      memory = output.memory
      editor = new Editor(width, height)

      const stored = sessionStorage.getItem(STORAGE_KEY)
      if (stored) {
        try {
          const replay = JSON.parse(stored) as Call[]
          for (const call of replay) apply(call)
          callLog = replay
        } catch {
          sessionStorage.removeItem(STORAGE_KEY)
        }
      }
      notify()
    })()
  }
  return initPromise
}

function requireEditor(): Editor {
  if (!editor) throw new Error('engine not initialized')
  return editor
}

function apply(call: Call): boolean | void {
  const e = requireEditor()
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
      return e.undo()
    case 'redo':
      return e.redo()
  }
}

function run(call: Call): void {
  if (!editor) return
  apply(call)
  callLog.push(call)
  schedulePersist()
  notify()
}

function schedulePersist(): void {
  if (persistTimer) clearTimeout(persistTimer)
  persistTimer = setTimeout(persistNow, PERSIST_DEBOUNCE_MS)
}

function persistNow(): void {
  if (persistTimer) clearTimeout(persistTimer)
  persistTimer = null
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(callLog))
  } catch {
    // Quota exceeded: the log is a dev convenience, so just stop persisting.
  }
}

// Don't lose the last debounced calls on a reload.
window.addEventListener('pagehide', () => {
  if (persistTimer) persistNow()
})

if (import.meta.hot) {
  // A Rust rebuild replaces paint_wasm.js, and Vite re-runs this module.
  // Components updated in place would then talk to a second engine with a
  // second editor, so reload the page instead and let the call-log replay
  // rebuild the drawing.
  import.meta.hot.accept(() => {
    if (persistTimer) persistNow()
    location.reload()
  })
}

// --- Actions -------------------------------------------------------------

export const setTool = (tool: Tool) => run(['tool', tool])
export const setPrimaryColor = (hex: string) => run(['primary', ...hexToRgb(hex)])
export const setSecondaryColor = (hex: string) => run(['secondary', ...hexToRgb(hex)])
export const setThickness = (n: number) => run(['thickness', n])
export const beginStroke = (x: number, y: number, button: number) => run(['begin', x, y, button])
export const addPoint = (x: number, y: number) => run(['point', x, y])
export const endStroke = (x: number, y: number) => run(['end', x, y])
export const cancel = () => run(['cancel'])
export const undo = () => run(['undo'])
export const redo = () => run(['redo'])

function hexToRgb(hex: string): [number, number, number] {
  const value = parseInt(hex.slice(1), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

// --- Undo state for the UI ------------------------------------------------

export interface HistoryState {
  canUndo: boolean
  canRedo: boolean
}

let historyState: HistoryState = { canUndo: false, canRedo: false }
const listeners = new Set<() => void>()

function notify(): void {
  if (!editor) return
  const canUndo = editor.can_undo()
  const canRedo = editor.can_redo()
  if (canUndo !== historyState.canUndo || canRedo !== historyState.canRedo) {
    historyState = { canUndo, canRedo }
    for (const listener of listeners) listener()
  }
}

/** For `useSyncExternalStore`. */
export function subscribeHistory(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getHistoryState(): HistoryState {
  return historyState
}

// --- Rendering -------------------------------------------------------------

// A view on WASM memory. Never cache it: memory.grow() detaches the backing
// ArrayBuffer, so build a fresh one for every read.
function layerImageData(ptr: number): ImageData {
  const e = requireEditor()
  if (!memory) throw new Error('engine not initialized')
  const view = new Uint8ClampedArray(memory.buffer, ptr, e.byte_len())
  return new ImageData(view, e.width(), e.height())
}

/**
 * Draws the image and preview layers onto two stacked canvases whenever the
 * editor's version changes, redrawing only the dirty rectangle. Returns a
 * function that stops the loop.
 */
export function startRenderLoop(
  imageCtx: CanvasRenderingContext2D,
  previewCtx: CanvasRenderingContext2D,
): () => void {
  const e = requireEditor()
  let lastVersion = -1
  let frame = 0

  const draw = () => {
    const version = e.version()
    if (version !== lastVersion) {
      const first = lastVersion === -1
      lastVersion = version
      const dirty = e.take_dirty()
      const [x, y, w, h] = first ? [0, 0, e.width(), e.height()] : Array.from(dirty)
      if (w > 0 && h > 0) {
        imageCtx.putImageData(layerImageData(e.image_ptr()), 0, 0, x, y, w, h)
        previewCtx.putImageData(layerImageData(e.preview_ptr()), 0, 0, x, y, w, h)
      }
    }
    frame = requestAnimationFrame(draw)
  }
  frame = requestAnimationFrame(draw)
  return () => cancelAnimationFrame(frame)
}
