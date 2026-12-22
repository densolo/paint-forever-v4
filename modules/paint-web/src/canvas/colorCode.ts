import { hexToHsl, hslToHex } from './hsl'

/** The ways the Edit colors window writes a color. Any of them can be pasted, whichever is chosen. */
export const COLOR_FORMATS = ['HEX', 'RGB', 'HSL', 'HSV'] as const
export type ColorFormat = (typeof COLOR_FORMATS)[number]

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const toHex = (rgb: number[]) => `#${rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`

/** A color (`#rrggbb`) as text, in CSS notation (HSV, which CSS lacks, the same way). */
export function formatColor(hex: string, format: ColorFormat): string {
  if (format === 'HEX') return hex
  if (format === 'RGB') return `rgb(${channels(hex).join(', ')})`
  const { h, s, l } = hexToHsl(hex)
  const text = (name: string, second: number, third: number) =>
    `${name}(${Math.round(h * 360) % 360}, ${Math.round(second * 100)}%, ${Math.round(third * 100)}%)`
  if (format === 'HSL') return text('hsl', s, l)
  const v = Math.max(...channels(hex)) / 255
  return text('hsv', v === 0 ? 0 : 2 * (1 - l / v), v)
}

/**
 * Reads a color code: `#ff8000`, `ff8000`, `#f80`, `rgb(255, 128, 0)`,
 * `255 128 0`, `hsl(30, 100%, 50%)`, `hsv(…)` or `hsb(…)`, with or without
 * commas. Transparency is ignored: the drawing colors are opaque. Null if the
 * text is something else.
 */
export function parseColor(text: string): string | null {
  const code = text.trim().toLowerCase().replace(/;$/, '')
  const hex = /^(?:#|0x)?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(code)?.[1]
  if (hex) return hex.length < 6 ? `#${[...hex.slice(0, 3)].map((c) => c + c).join('')}` : `#${hex.slice(0, 6)}`

  const match = /^(?:(rgb|hsl|hsv|hsb)a?\s*\(([^()]*)\)|([^()]*))$/.exec(code)
  if (!match) return null
  const kind = match[1] ?? 'rgb'
  const parts = (match[2] ?? match[3]).split(/[\s,/]+/).filter(Boolean)
  // Without a name, exactly three numbers; with one, a fourth is the opacity.
  if (parts.length !== 3 && !(match[1] && parts.length === 4)) return null
  const numbers = parts.map((p) => (/^-?(\d+\.?\d*|\.\d+)(%|deg|°)?$/.test(p) ? parseFloat(p) : NaN))
  if (numbers.some(Number.isNaN)) return null
  const [a, b, c] = numbers

  if (kind === 'rgb') {
    const rgb = [a, b, c].map((v, i) => (parts[i].endsWith('%') ? v * 2.55 : v))
    return rgb.every((v) => v >= 0 && v <= 255) ? toHex(rgb) : null
  }
  if (b < 0 || b > 100 || c < 0 || c > 100) return null
  const h = (((a % 360) + 360) % 360) / 360
  if (kind === 'hsl') return hslToHex({ h, s: b / 100, l: c / 100 })
  const v = c / 100
  const l = v * (1 - b / 200)
  return hslToHex({ h, s: l === 0 || l === 1 ? 0 : (v - l) / Math.min(l, 1 - l), l })
}
