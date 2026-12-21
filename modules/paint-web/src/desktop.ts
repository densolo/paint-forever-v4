/**
 * The desktop app the web app may run in (`modules/paint-mac-desktop`), and
 * platform details for labels.
 *
 * The macOS app injects `window.paintDesktop` before the page loads and listens
 * on `window.webkit.messageHandlers.paintDesktop`. In the desktop app the page hides its
 * own File menu and Help link (the native menu bar has them), copies and
 * pastes images through the system pasteboard, and runs the native menus'
 * commands through `window.paintDesktopRun` (registered by `MainWindow`).
 */

export interface DesktopInfo {
  platform: 'mac'
}

/** Messages to the desktop app. */
export type DesktopMessage =
  | { type: 'state'; canUndo: boolean; canRedo: boolean; hasSelection: boolean }
  | { type: 'copyImage'; png: string }
  | { type: 'copyText'; text: string }
  | { type: 'paste' }

/** What a native command returns: data for the desktop app to put on the pasteboard. */
export type DesktopResult = { kind: 'image'; png: string } | { kind: 'text'; text: string } | null

declare global {
  interface Window {
    paintDesktop?: DesktopInfo
    paintDesktopRun?: (command: string, arg?: string) => DesktopResult | Promise<DesktopResult>
    webkit?: { messageHandlers?: { paintDesktop?: { postMessage(message: DesktopMessage): void } } }
  }
}

/** The desktop app the page runs in, or null in a browser. */
export const desktop: DesktopInfo | null = typeof window !== 'undefined' ? (window.paintDesktop ?? null) : null

/** Sends a message to the desktop app; does nothing in a browser. */
export function postToDesktop(message: DesktopMessage): void {
  window.webkit?.messageHandlers?.paintDesktop?.postMessage(message)
}

/** Whether the keyboard is an Apple one (macOS, iPadOS, iOS). */
export const isApple: boolean =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent)

/**
 * A shortcut label in the platform's style: `Ctrl+Shift+X` stays as written
 * on Windows and Linux and becomes `⇧⌘X` on Apple keyboards; `Ctrl+Y` (redo)
 * becomes `⇧⌘Z`, the Mac's redo.
 */
export function shortcut(label: string, apple = isApple): string {
  if (!apple || !label.startsWith('Ctrl+')) return label
  if (label === 'Ctrl+Y') return '⇧⌘Z'
  const parts = label.split('+').slice(1)
  const key = parts.pop() ?? ''
  const shift = parts.includes('Shift') ? '⇧' : ''
  const named: Record<string, string> = { Plus: '+', Minus: '−' }
  return `${shift}⌘${named[key] ?? key}`
}

/** Base64 of bytes, for PNGs sent to the desktop app. */
export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

/** A Blob from base64, for PNGs the desktop app sends. */
export function base64ToBlob(base64: string, type = 'image/png'): Blob {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type })
}
