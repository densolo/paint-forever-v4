import { STORAGE_NAME } from '../persistence/storageName'
import type { Brush, Rotation, Shape, Tool } from '../../wasm/paint_wasm.js'

/**
 * One recorded engine action. Pixel payloads (paste, stamped text, an
 * opened file) are base64 strings, so the log stays JSON.
 */
export type Call =
  | ['tool', Tool]
  | ['primary', number, number, number, number?]
  | ['secondary', number, number, number, number?]
  | ['slot', 1 | 2]
  | ['lineThickness', number]
  | ['eraserThickness', number]
  | ['brushThickness', number]
  | ['brush', Brush]
  | ['transparent', boolean]
  | ['shape', Shape]
  | ['outline', boolean]
  | ['fill', boolean]
  | ['shift', boolean]
  | ['screenScale', number]
  | ['begin', number, number, number]
  | ['point', number, number]
  | ['end', number, number]
  | ['tick']
  | ['cancel']
  | ['settle']
  | ['undo']
  | ['redo']
  | ['selectAll']
  | ['deleteSelection']
  | ['crop']
  | ['rotate', Rotation]
  | ['resize', number, number]
  | ['skew', number, number]
  | ['canvasSize', number, number]
  | ['paste', number, number, number, number, string]
  | ['stamp', number, number, number, number, string]
  | ['load', number, number, string]

/** An action with its sequence number (the engine numbers every action). */
export type Entry = [seq: number, call: Call]

const DEFAULT_KEY = `${STORAGE_NAME}:log-tail`
const LEGACY_KEY = `${STORAGE_NAME}:call-log`
const PERSIST_DEBOUNCE_MS = 300

/**
 * The actions since the last saved snapshot, kept in `sessionStorage`.
 *
 * After a reload, the engine restores the snapshot (IndexedDB) and replays
 * the entries newer than it. The autosaver trims the tail after each save,
 * so it holds only a few seconds of actions. `sessionStorage` writes are
 * synchronous, so the tail is flushed reliably on `pagehide`.
 */
export class CallLog {
  private entries: Entry[] = []
  /** The entries no longer fit (a large pasted image): no more tries until
   * some are dropped, since each one encodes megabytes and stalls the page. */
  private full = false
  private timer: ReturnType<typeof setTimeout> | null = null
  private readonly key: string
  private readonly onPageHide = () => this.flush()

  constructor(key: string = DEFAULT_KEY) {
    this.key = key
    sessionStorage.removeItem(LEGACY_KEY) // the old full log, before snapshots
    // pagehide also fires on location.reload(), so pending entries survive it.
    window.addEventListener('pagehide', this.onPageHide)
  }

  /** Returns the stored entries and continues recording after them. */
  load(): Entry[] {
    const stored = sessionStorage.getItem(this.key)
    this.entries = []
    if (stored) {
      try {
        this.entries = JSON.parse(stored) as Entry[]
      } catch {
        sessionStorage.removeItem(this.key)
      }
    }
    return this.entries.slice()
  }

  record(seq: number, call: Call): void {
    this.entries.push([seq, call])
    this.schedule()
  }

  /** Drops the entries a snapshot already includes (`seq <= upTo`). */
  trim(upTo: number): void {
    const kept = this.entries.filter(([seq]) => seq > upTo)
    if (kept.length === this.entries.length) return
    this.entries = kept
    this.writeNow()
  }

  /** Drops every entry. */
  clear(): void {
    this.entries = []
    this.writeNow()
  }

  /** Writes pending entries now. */
  flush(): void {
    if (this.timer) this.writeNow()
  }

  dispose(): void {
    this.flush()
    window.removeEventListener('pagehide', this.onPageHide)
  }

  private schedule(): void {
    if (this.full) return
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => this.writeNow(), PERSIST_DEBOUNCE_MS)
  }

  private writeNow(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    this.full = false
    try {
      sessionStorage.setItem(this.key, JSON.stringify(this.entries))
    } catch {
      // Quota exceeded: snapshots still cover everything up to the last save.
      this.full = true
    }
  }
}
