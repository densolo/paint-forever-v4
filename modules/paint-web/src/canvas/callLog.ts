import type { Tool } from '../wasm/paint_wasm.js'

/** One recorded engine action. */
export type Call =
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

const DEFAULT_KEY = 'paint-forever:call-log'
const PERSIST_DEBOUNCE_MS = 300

/**
 * Dev convenience: records every engine action in `sessionStorage`, so that
 * after a reload (a Rust rebuild reloads the page and wipes WASM memory) the
 * engine can replay them and rebuild the drawing, undo history included.
 *
 * Remove once open/save exists; a PNG snapshot can take its place.
 */
export class CallLog {
  private calls: Call[] = []
  private timer: ReturnType<typeof setTimeout> | null = null
  private readonly key: string
  private readonly onPageHide = () => this.flush()

  constructor(key: string = DEFAULT_KEY) {
    this.key = key
    // pagehide also fires on location.reload(), so pending calls survive it.
    window.addEventListener('pagehide', this.onPageHide)
  }

  /** Returns the stored calls and continues recording after them. */
  load(): Call[] {
    const stored = sessionStorage.getItem(this.key)
    if (!stored) return []
    try {
      this.calls = JSON.parse(stored) as Call[]
    } catch {
      sessionStorage.removeItem(this.key)
      this.calls = []
    }
    return this.calls.slice()
  }

  record(call: Call): void {
    this.calls.push(call)
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => this.flush(), PERSIST_DEBOUNCE_MS)
  }

  /** Writes pending calls now. */
  flush(): void {
    if (!this.timer) return
    clearTimeout(this.timer)
    this.timer = null
    try {
      sessionStorage.setItem(this.key, JSON.stringify(this.calls))
    } catch {
      // Quota exceeded: the log is a dev convenience, so just stop persisting.
    }
  }

  dispose(): void {
    this.flush()
    window.removeEventListener('pagehide', this.onPageHide)
  }
}
