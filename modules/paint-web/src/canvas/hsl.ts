/** Hue, saturation and luminosity, each 0–1: the axes of Paint's Edit colors window. */
export interface Hsl {
  h: number
  s: number
  l: number
}

export function hexToHsl(hex: string): Hsl {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  const l = (max + min) / 2
  if (d === 0) return { h: 0, s: 0, l }
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return { h: h / 6, s: d / (1 - Math.abs(2 * l - 1)), l }
}

export function hslToHex({ h, s, l }: Hsl): string {
  const a = s * Math.min(l, 1 - l)
  const channel = (n: number) => {
    const k = (n + h * 12) % 12
    const v = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(v * 255).toString(16).padStart(2, '0')
  }
  return `#${channel(0)}${channel(8)}${channel(4)}`
}

/**
 * A color picked in the rainbow field. Black and white have no hue to see:
 * from them, the pick starts at medium luminosity, or the field would seem dead.
 */
export function pickHue(from: Hsl, h: number, s: number): Hsl {
  return { h, s, l: from.l < 0.02 || from.l > 0.98 ? 0.5 : from.l }
}
