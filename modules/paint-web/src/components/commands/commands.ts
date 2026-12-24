import { newPictureSize } from '../../canvas/view/pictureSize'
import type { Engine } from '../../canvas/engine/engine'
import { fromBase64, toBase64 } from '../../canvas/pixels/codec'
import { blankImage, decodeImage, download, encodeImage, encodePng, pickImageFile, type ImageFormat, type Pixels } from '../../canvas/pixels/files'
import { baseName, currentFile, fileName, formatOf, isUnsaved, lastStep, setCurrentFile, type CurrentFile } from '../../canvas/persistence/currentFile'
import { platform } from '../../platform'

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
    await platform.copyImage(selection)
    return true
  } catch (error) {
    report('Copy', error)
    return false
  }
}

export async function cut(engine: Engine): Promise<void> {
  if (await copy(engine)) engine.deleteSelection()
}

/** Pastes the clipboard image at `corner()`, the top-left of the visible area. */
export async function paste(engine: Engine, corner: () => { x: number; y: number }): Promise<void> {
  try {
    const image = await platform.readClipboardImage()
    if (image) pasteImage(engine, image, corner())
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

/** File > Open: the browser's file chooser, or the platform's open panel. */
export async function openFile(engine: Engine): Promise<void> {
  if (platform.nativeFiles) return platform.requestOpen()
  const file = await pickImageFile()
  if (file) await openImageFile(engine, file, file.name)
}

/**
 * Replaces the picture with an image file, after asking when that would lose
 * drawing (the file is chosen first: a question before the file chooser
 * would cost the click that lets the page open it).
 */
export async function openImageFile(engine: Engine, blob: Blob, name: string): Promise<boolean> {
  try {
    const image = await decodeImage(blob)
    if (engine.getState().canUndo && !confirm(`Discard the current picture and open ${name}?`)) return false
    engine.loadImage(image.width, image.height, image.pixels)
    setCurrentFile({ base: baseName(name), format: formatOf(name), step: lastStep(engine.history.layout()) })
    platform.fileOpened(name)
    return true
  } catch (error) {
    report('Open', error)
    return false
  }
}

/** The newest undo step in the last encoded picture; drawing may go on while its file is written. */
let encodedStep = 0

/** The whole picture encoded as PNG or JPEG, with pending tool work committed first. */
export async function encodePicture(engine: Engine, format: ImageFormat): Promise<Blob> {
  engine.settle()
  encodedStep = lastStep(engine.history.layout())
  return encodeImage(imagePixels(engine), format)
}

/**
 * Saves the picture through the browser's download, into its downloads
 * folder, and remembers the name for the next Save. The browser adds its own
 * "(1)" style suffix when a file of that name is already there.
 */
export async function downloadPicture(engine: Engine, file: CurrentFile): Promise<void> {
  try {
    download(await encodePicture(engine, file.format), fileName(file))
    setSavedFile(file)
  } catch (error) {
    report('Save', error)
  }
}

/** The last encoded picture is now in this file. */
export function setSavedFile({ base, format }: CurrentFile): void {
  setCurrentFile({ base, format, step: encodedStep })
}

/** Whether closing the window would lose drawing: pending tool work is committed first. */
export function closingState(engine: Engine): { unsaved: boolean; file: string | null } {
  engine.settle()
  const file = currentFile()
  return { unsaved: isUnsaved(engine.history.layout(), file), file: file && fileName(file) }
}

/** Pastes a base64 PNG the platform read from the system clipboard (the `pasteImage` menu command). */
export async function pastePng(engine: Engine, base64: string, at = { x: 0, y: 0 }): Promise<void> {
  try {
    pasteImage(engine, await decodeImage(new Blob([new Uint8Array(fromBase64(base64))], { type: 'image/png' })), at)
  } catch (error) {
    report('Paste', error)
  }
}

/** The selection as a base64 PNG, for the platform's Copy and Cut menu commands. */
export async function selectionPng(engine: Engine): Promise<string | null> {
  const selection = engine.copySelection()
  return selection ? toBase64(new Uint8Array(await (await encodePng(selection)).arrayBuffer())) : null
}

/** Opens a new tab with a blank picture (File > New tab). `noopener` gives it no copy of this tab's `sessionStorage`, so its own tab id. */
export function newTab(): void {
  window.open(location.href, '_blank', 'noopener')
}

/**
 * Opens a closed tab's picture (File > Restore closed picture): in place of
 * this one if nothing was done to it yet, otherwise in a new tab or window.
 */
export function restorePicture(engine: Engine, id: string): void {
  const { canUndo, canRedo } = engine.getState()
  platform.openPicture(id, !canUndo && !canRedo && !currentFile())
}

/** Starts a new picture; false if the user kept the current one. */
export function newFile(engine: Engine): boolean {
  if (engine.getState().canUndo && !confirm('Discard the current picture and start a new one?')) return false
  const { width, height } = newPictureSize()
  const image = blankImage(width, height)
  engine.loadImage(image.width, image.height, image.pixels)
  setCurrentFile(null)
  platform.fileOpened(null)
  return true
}
