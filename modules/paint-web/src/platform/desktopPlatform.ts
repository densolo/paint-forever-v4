import { toBase64 } from '../canvas/pixels/codec'
import { encodePng, type Pixels } from '../canvas/pixels/files'
import { claimTabId, type TabIdentity } from '../canvas/persistence/tabIdentity'
import type { Platform, PlatformState, MenuCommandRunner } from './platform'

/**
 * The desktop app (`modules/paint-mac-desktop`). It injects
 * `window.paintDesktop` before the page loads, listens on
 * `window.webkit.messageHandlers.paintDesktop`, and runs its menu bar's
 * commands through `window.paintDesktopRun`.
 */
export class DesktopPlatform implements Platform {
  readonly kind = 'desktop'
  readonly hasMenuBar = true

  private readonly info: DesktopInfo
  private readonly post: (message: DesktopMessage) => void

  constructor(
    info: DesktopInfo,
    post: (message: DesktopMessage) => void = (message) => window.webkit?.messageHandlers?.paintDesktop?.postMessage(message),
  ) {
    this.info = info
    this.post = post
  }

  /** The window names its picture: a web view's `sessionStorage` doesn't survive quitting the app. */
  resolveIdentity(): Promise<TabIdentity> {
    return claimTabId(this.info.windowId ?? null)
  }

  /** The app's other windows, which aren't open yet while it relaunches. */
  get keptPictures(): readonly string[] {
    return this.info.keep ?? []
  }

  /** The app writes the system pasteboard itself: no permission prompt. */
  async copyText(text: string): Promise<void> {
    this.post({ type: 'copyText', text })
  }

  async copyImage(image: Pixels): Promise<void> {
    const png = new Uint8Array(await (await encodePng(image)).arrayBuffer())
    this.post({ type: 'copyImage', png: toBase64(png) })
  }

  /** The app reads the pasteboard and answers with the `pasteImage` (or `pasteText`) command. */
  async readClipboardImage(): Promise<Pixels | null> {
    this.post({ type: 'paste' })
    return null
  }

  readonly nativeFiles = true

  /**
   * The app shows its open panel and sends the file with `openImage`. (A file
   * input clicked from a menu command, which isn't a click in the page, is
   * sometimes ignored by WebKit.)
   */
  requestOpen(): void {
    this.post({ type: 'open' })
  }

  /** The app shows its save panel and asks for the bytes with `encodeImage`. */
  requestSave(saveAs: boolean): void {
    this.post({ type: 'save', saveAs })
  }

  /** The app pairs the name with the file its open panel returned, so Save can write back to it. */
  fileOpened(name: string | null): void {
    this.post({ type: 'file', name })
  }

  openPicture(id: string): void {
    this.post({ type: 'openPicture', id })
  }

  reportState(state: PlatformState): void {
    this.post({ type: 'state', ...state })
  }

  /** ⌘N opens a window, ⌘W closes one, ⌘S and ⇧⌘S save; the page's Ctrl+ shortcuts stay. */
  ownsShortcut(event: KeyboardEvent): boolean {
    return event.metaKey && ['n', 'w', 's'].includes(event.key.toLowerCase())
  }

  onMenuCommand(run: MenuCommandRunner): () => void {
    window.paintDesktopRun = run
    return () => {
      if (window.paintDesktopRun === run) delete window.paintDesktopRun
    }
  }
}

/** `window.paintDesktop`, injected by the app. */
export interface DesktopInfo {
  os: 'mac'
  /** The picture this window shows: the page's tab id. */
  windowId?: string
  /** Pictures of the app's other windows, open or to be reopened. */
  keep?: string[]
}

/** Messages to the app. */
export type DesktopMessage =
  | { type: 'state'; canUndo: boolean; canRedo: boolean; hasSelection: boolean }
  | { type: 'copyImage'; png: string }
  | { type: 'copyText'; text: string }
  | { type: 'paste' }
  | { type: 'open' }
  | { type: 'save'; saveAs: boolean }
  | { type: 'file'; name: string | null }
  | { type: 'openPicture'; id: string }

declare global {
  interface Window {
    paintDesktop?: DesktopInfo
    paintDesktopRun?: MenuCommandRunner
    webkit?: { messageHandlers?: { paintDesktop?: { postMessage(message: DesktopMessage): void } } }
  }
}
