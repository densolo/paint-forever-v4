import { copyToClipboard, readClipboardImage, type Pixels } from '../canvas/files'
import { sessionTabIdentity, type TabIdentity } from '../canvas/persistence/tabIdentity'
import type { Host } from './host'

/** A browser tab: the page has its own menus, the tab id lives in `sessionStorage`. */
export class BrowserHost implements Host {
  readonly kind = 'browser'
  readonly hasMenuBar = false
  readonly keptPictures: readonly string[] = []

  resolveIdentity(): Promise<TabIdentity> {
    return sessionTabIdentity()
  }

  copyImage(image: Pixels): Promise<void> {
    return copyToClipboard(image)
  }

  readClipboardImage(): Promise<Pixels | null> {
    return readClipboardImage()
  }

  reportState(): void {}

  ownsShortcut(): boolean {
    return false
  }

  onMenuCommand(): () => void {
    return () => {}
  }
}
