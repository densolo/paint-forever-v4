import type { Pixels } from '../canvas/pixels/files'
import type { TabIdentity } from '../canvas/persistence/tabIdentity'

/**
 * What the page runs in: a browser tab (`BrowserPlatform`) or the desktop app
 * (`DesktopPlatform`, the Mac app in `modules/paint-mac-desktop`). Everything that
 * differs between the two goes through this interface; `platform/index.ts` picks
 * the implementation once per page.
 */
export interface Platform {
  readonly kind: 'browser' | 'desktop'

  /** The platform has its own menu bar (File, Help), so the page hides its File menu and Help link. */
  readonly hasMenuBar: boolean

  /** Which saved picture this page shows (its tab id), resolved once per page by the persistence session. */
  resolveIdentity(): Promise<TabIdentity>

  /** Pictures that housekeeping must keep even though no open page holds them. */
  readonly keptPictures: readonly string[]

  /** Puts text on the system clipboard. */
  copyText(text: string): Promise<void>

  /** Puts an image on the system clipboard. */
  copyImage(image: Pixels): Promise<void>

  /**
   * The clipboard's image, or null. The desktop app answers later instead,
   * through the `pasteImage` menu command, so there it always resolves null.
   */
  readClipboardImage(): Promise<Pixels | null>

  /**
   * The platform opens and saves files itself, with its own panels (the Mac
   * app): Open goes to `requestOpen`, which answers with the `openImage` menu
   * command; Save to `requestSave`, which encodes the picture through
   * `encodeImage`. A browser has a file input and the page's Save dialog instead.
   */
  readonly nativeFiles: boolean

  /** File > Open through the platform's own open panel. */
  requestOpen(): void

  /** Save (or, with `saveAs`, Save As…) through the platform's own panel. */
  requestSave(saveAs: boolean): void

  /** The picture now comes from this file (File > Open), or from none (File > New). */
  fileOpened(name: string | null): void

  /**
   * Opens a closed picture (File > Restore closed picture): in a new tab or
   * window, or with `here` in this tab, whose picture is then closed. The Mac
   * app always opens a window.
   */
  openPicture(id: string, here: boolean): void

  /** Tells the platform the undo and selection state (its menu items enable from it). */
  reportState(state: PlatformState): void

  /** Whether a key press belongs to the platform's menu bar, so the page must leave it alone. */
  ownsShortcut(event: KeyboardEvent): boolean

  /** Lets the platform's menu bar run commands in the page. Returns a function that stops it. */
  onMenuCommand(run: MenuCommandRunner): () => void
}

export interface PlatformState {
  canUndo: boolean
  canRedo: boolean
  hasSelection: boolean
}

/** What a menu command returns to the platform, mostly data for the clipboard. */
export type MenuCommandResult =
  | { kind: 'image'; png: string }
  | { kind: 'text'; text: string }
  /** An encoded picture (`encodeImage`), base64. */
  | { kind: 'file'; data: string }
  /** Whether closing the window would lose drawing, and the picture's file name (`closing`). */
  | { kind: 'closing'; unsaved: boolean; file: string | null }
  | null

export type MenuCommandRunner = (command: string, arg?: string) => Promise<MenuCommandResult>
