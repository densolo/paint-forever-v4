import type { Engine } from '../canvas/engine'
import { blankImage, copyToClipboard, decodeImage, download, encodePng, pickImageFile, readClipboardImage, type Pixels } from '../canvas/files'
import { base64ToBlob, blobToBase64, postToDesktop, desktop } from '../desktop'

/**
 * Ribbon and shortcut commands that need the browser (files, clipboard).
 * Failures (a denied clipboard permission, a file that isn't an image) are
 * reported with `alert`, as a desktop app would show a dialog.
 */

function report(what: string, error: unknown) {
  console.warn(`[${what}]`, error)
  alert(`${what} failed: ${error instanceof Error ? error.message : String(error)}`)
}

/** The whole image's pixels. */
function imagePixels(engine: Engine): Pixels {
  return { width: engine.width, height: engine.height, pixels: engine.copyImageRect(0, 0, engine.width, engine.height) }
}

/**
 * Puts the selection's pixels on the clipboard. It doesn't settle first: a
 * pasted, moved or scaled image is still floating, and committing it would
 * drop the selection, so nothing would be copied. As in MS Paint, the
 * selection stays as it is.
 */
export async function copy(engine: Engine): Promise<boolean> {
  const selection = engine.copySelection()
  if (!selection) return false
  try {
    // The Mac app writes the system pasteboard itself: no permission prompt.
    if (desktop) postToDesktop({ type: 'copyImage', png: await blobToBase64(await encodePng(selection)) })
    else await copyToClipboard(selection)
    return true
  } catch (error) {
    report('Copy', error)
    return false
  }
}

export async function cut(engine: Engine): Promise<void> {
  if (await copy(engine)) engine.deleteSelection()
}

/** Pastes the clipboard image at the top-left of the visible area. */
export async function paste(engine: Engine, at = { x: 0, y: 0 }): Promise<void> {
  // The Mac app reads the system pasteboard and answers with paintDesktopRun('pasteImage').
  if (desktop) return postToDesktop({ type: 'paste' })
  try {
    const image = await readClipboardImage()
    if (image) pasteImage(engine, image, at)
  } catch (error) {
    report('Paste', error)
  }
}

/**
 * Pastes pixels as a floating selection. A pasted image larger than the
 * canvas enlarges the canvas first, as MS Paint does.
 */
export function pasteImage(engine: Engine, image: Pixels, at = { x: 0, y: 0 }): void {
  const w = Math.max(engine.width, image.width)
  const h = Math.max(engine.height, image.height)
  if (w !== engine.width || h !== engine.height) engine.setCanvasSize(w, h)
  const x = Math.max(0, Math.min(at.x, w - image.width))
  const y = Math.max(0, Math.min(at.y, h - image.height))
  engine.paste(x, y, image.width, image.height, image.pixels)
}

export async function openFile(engine: Engine): Promise<void> {
  const file = await pickImageFile()
  if (!file) return
  try {
    const image = await decodeImage(file)
    engine.loadImage(image.width, image.height, image.pixels)
    document.title = `${file.name} - Paint`
  } catch (error) {
    report('Open', error)
  }
}

export async function saveFile(engine: Engine, name = 'Untitled.png'): Promise<void> {
  engine.settle()
  try {
    download(await encodePng(imagePixels(engine)), name)
  } catch (error) {
    report('Save', error)
  }
}

/** Pastes a PNG the desktop app read from the system pasteboard. */
export async function pastePng(engine: Engine, base64: string, at = { x: 0, y: 0 }): Promise<void> {
  try {
    pasteImage(engine, await decodeImage(base64ToBlob(base64)), at)
  } catch (error) {
    report('Paste', error)
  }
}

/** The selection as a base64 PNG, for the desktop app's Copy and Cut. */
export async function selectionPng(engine: Engine): Promise<string | null> {
  const selection = engine.copySelection()
  return selection ? blobToBase64(await encodePng(selection)) : null
}

export function newFile(engine: Engine, width = 800, height = 600): void {
  if (engine.getState().canUndo && !confirm('Discard the current picture and start a new one?')) return
  const image = blankImage(width, height)
  engine.loadImage(image.width, image.height, image.pixels)
  document.title = 'Untitled - Paint'
}
