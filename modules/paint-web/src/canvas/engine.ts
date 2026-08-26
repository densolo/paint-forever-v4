import init, { Canvas as WasmCanvas } from '../wasm/paint_wasm.js'

export type Action =
  | { type: 'stroke'; x: number; y: number; radius: number; r: number; g: number; b: number }
  | { type: 'flood_fill'; x: number; y: number; r: number; g: number; b: number }

const STORAGE_KEY = 'paint-forever:action-log'
const PERSIST_DEBOUNCE_MS = 300

let canvas: WasmCanvas | null = null
let memory: WebAssembly.Memory | null = null
let actionLog: Action[] = []
let persistTimer: ReturnType<typeof setTimeout> | null = null
let initPromise: Promise<void> | null = null

// React StrictMode double-invokes effects in dev, which would otherwise race
// two concurrent init() calls and leave the Canvas wrapper pointing at a
// different wasm instance than the one JS ends up calling into. Caching the
// in-flight promise makes initEngine idempotent regardless of call count.
//
// WASM module reload during dev wipes the pixel buffer; replaying the
// persisted action log into the fresh Canvas instance is how test drawings
// survive a Rust rebuild.
export function initEngine(width: number, height: number): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      const output = await init()
      memory = output.memory
      canvas = new WasmCanvas(width, height)

      const stored = sessionStorage.getItem(STORAGE_KEY)
      if (!stored) return
      try {
        const replay = JSON.parse(stored) as Action[]
        for (const action of replay) applyAction(action, false)
        actionLog = replay
      } catch {
        sessionStorage.removeItem(STORAGE_KEY)
      }
    })()
  }
  return initPromise
}

function applyAction(action: Action, record: boolean): void {
  if (!canvas) throw new Error('engine not initialized')
  if (action.type === 'stroke') {
    canvas.stroke(action.x, action.y, action.radius, action.r, action.g, action.b)
  } else {
    canvas.flood_fill(action.x, action.y, action.r, action.g, action.b)
  }
  if (record) {
    actionLog.push(action)
    schedulePersist()
  }
}

export function stroke(x: number, y: number, radius: number, r: number, g: number, b: number): void {
  applyAction({ type: 'stroke', x, y, radius, r, g, b }, true)
}

export function floodFill(x: number, y: number, r: number, g: number, b: number): void {
  applyAction({ type: 'flood_fill', x, y, r, g, b }, true)
}

function schedulePersist(): void {
  if (persistTimer) clearTimeout(persistTimer)
  persistTimer = setTimeout(() => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(actionLog))
  }, PERSIST_DEBOUNCE_MS)
}

// Never cache this view — memory.grow() detaches the backing ArrayBuffer, so
// callers must re-derive it on every read.
export function getPixelView(): Uint8ClampedArray {
  if (!canvas || !memory) throw new Error('engine not initialized')
  return new Uint8ClampedArray(memory.buffer, canvas.pixels_ptr(), canvas.len())
}

export function render(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const snapshot = new Uint8ClampedArray(getPixelView())
  ctx.putImageData(new ImageData(snapshot, width, height), 0, 0)
}
