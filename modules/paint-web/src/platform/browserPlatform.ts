import { copyToClipboard, readClipboardImage, type Pixels } from '../canvas/pixels/files'
import { restoreUrl, sessionTabIdentity, type TabIdentity } from '../canvas/persistence/tabIdentity'
import type { Platform } from './platform'

/** A browser tab: the page has its own menus, the tab id lives in `sessionStorage`. */
export class BrowserPlatform implements Platform {
  readonly kind = 'browser'
  readonly hasMenuBar = false
  readonly keptPictures: readonly string[] = []

  resolveIdentity(): Promise<TabIdentity> {
    return sessionTabIdentity()
  }

  copyText(text: string): Promise<void> {
    return navigator.clipboard.writeText(text)
  }

  copyImage(image: Pixels): Promise<void> {
    return copyToClipboard(image)
  }

  readClipboardImage(): Promise<Pixels | null> {
    return readClipboardImage()
  }

  readonly nativeFiles = false

  requestOpen(): void {}

  requestSave(): void {}

  fileOpened(): void {}

  openPicture(id: string, here: boolean): void {
    if (!here) {
      window.open(restoreUrl(id), '_blank', 'noopener')
      return
    }
    // Only the hash changes, which alone wouldn't load the page again.
    location.replace(restoreUrl(id))
    location.reload()
  }

  reportState(): void {}

  ownsShortcut(): boolean {
    return false
  }

  onMenuCommand(): () => void {
    return () => {}
  }
}
