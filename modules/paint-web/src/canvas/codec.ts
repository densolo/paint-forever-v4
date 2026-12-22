/** Base64 for pixel payloads in the call log (JSON in `sessionStorage`). */

export function toBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

export function fromBase64(text: string): Uint8Array {
  const binary = atob(text)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i)
  return out
}

/** `#rrggbb` → [r, g, b]. */
export function hexToRgb(hex: string): [number, number, number] {
  const value = parseInt(hex.slice(1), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

export function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')
}

/** The drawing color that clears the picture; the others are `#rrggbb`. */
export const TRANSPARENT = 'transparent'

export function colorToRgba(color: string): [number, number, number, number] {
  return color === TRANSPARENT ? [0, 0, 0, 0] : [...hexToRgb(color), 255]
}

/** Alpha is 255 when left out: call logs written before transparency have none. */
export function rgbaToColor(r: number, g: number, b: number, a = 255): string {
  return a === 0 ? TRANSPARENT : rgbToHex(r, g, b)
}
