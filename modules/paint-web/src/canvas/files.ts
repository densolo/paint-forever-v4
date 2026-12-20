/**
 * Opening, saving and the clipboard: the browser decodes and encodes image
 * files, and the engine only ever sees RGBA pixels.
 */

export interface Pixels {
  width: number
  height: number
  pixels: Uint8Array
}

/** Decodes an image file (PNG, JPEG, BMP, GIF, WebP...) into RGBA pixels. */
export async function decodeImage(blob: Blob): Promise<Pixels> {
  const bitmap = await createImageBitmap(blob)
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close()
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data
  return { width: canvas.width, height: canvas.height, pixels: new Uint8Array(data.buffer) }
}

/** Encodes RGBA pixels as PNG. */
export function encodePng({ width, height, pixels }: Pixels): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0)
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('PNG encoding failed'))), 'image/png'),
  )
}

/** Saves a blob through the browser's download. */
export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Asks for an image file. Resolves with null if the user cancels. */
export function pickImageFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.onchange = () => resolve(input.files?.[0] ?? null)
    input.oncancel = () => resolve(null)
    input.click()
  })
}

/** Puts pixels on the system clipboard as PNG. */
export async function copyToClipboard(image: Pixels): Promise<void> {
  const blob = await encodePng(image)
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
}

/** Reads an image from the system clipboard, or null if it holds none. */
export async function readClipboardImage(): Promise<Pixels | null> {
  const items = await navigator.clipboard.read()
  for (const item of items) {
    const type = item.types.find((t) => t.startsWith('image/'))
    if (type) return decodeImage(await item.getType(type))
  }
  return null
}

/** A blank white image (File > New). */
export function blankImage(width: number, height: number): Pixels {
  return { width, height, pixels: new Uint8Array(width * height * 4).fill(255) }
}
