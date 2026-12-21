import type { Pixels } from '../canvas/files'
import type { TabIdentity } from '../canvas/persistence/tabIdentity'

/**
 * What the page runs in: a browser tab (`BrowserHost`) or the desktop app
 * (`DesktopHost`, the Mac app in `modules/paint-mac-desktop`). Everything that
 * differs between the two goes through this interface; `host/index.ts` picks
 * the implementation once per page.
 */
export interface Host {
  readonly kind: 'browser' | 'desktop'

  /** The host has its own menu bar (File, Help), so the page hides its File menu and Help link. */
  readonly hasMenuBar: boolean

  /** Which saved picture this page shows (its tab id), resolved once per page by the persistence session. */
  resolveIdentity(): Promise<TabIdentity>

  /** Pictures that housekeeping must keep even though no open page holds them. */
  readonly keptPictures: readonly string[]

  /** Puts an image on the system clipboard. */
  copyImage(image: Pixels): Promise<void>

  /**
   * The clipboard's image, or null. The desktop app answers later instead,
   * through the `pasteImage` menu command, so there it always resolves null.
   */
  readClipboardImage(): Promise<Pixels | null>

  /** Tells the host the undo and selection state (its menu items enable from it). */
  reportState(state: HostState): void

  /** Whether a key press belongs to the host's menu bar, so the page must leave it alone. */
  ownsShortcut(event: KeyboardEvent): boolean

  /** Lets the host's menu bar run commands in the page. Returns a function that stops it. */
  onMenuCommand(run: MenuCommandRunner): () => void
}

export interface HostState {
  canUndo: boolean
  canRedo: boolean
  hasSelection: boolean
}

/** What a menu command returns: data for the host to put on the clipboard. */
export type MenuCommandResult = { kind: 'image'; png: string } | { kind: 'text'; text: string } | null

export type MenuCommandRunner = (command: string, arg?: string) => Promise<MenuCommandResult>
