/**
 * Renders text-tool text into RGBA pixels with Canvas 2D, for
 * `Engine.stamp`. The core has no font engine: text is the one tool whose
 * pixels come from the browser.
 */

export interface TextStyle {
  family: string
  /** Font size in image pixels. */
  size: number
  bold: boolean
  italic: boolean
  underline: boolean
  /** Text color, `#rrggbb`. */
  color: string
  /** Box background (`#rrggbb`), or null for a transparent box. */
  background: string | null
}

export const DEFAULT_TEXT_STYLE: TextStyle = {
  family: 'Calibri, Carlito, "Segoe UI", sans-serif',
  size: 16,
  bold: false,
  italic: false,
  underline: false,
  color: '#000000',
  background: null,
}

/** The CSS font shorthand for a style. */
export function cssFont(style: TextStyle): string {
  return `${style.italic ? 'italic ' : ''}${style.bold ? 'bold ' : ''}${style.size}px ${style.family}`
}

export const LINE_HEIGHT = 1.25

/** Splits text into lines that fit `width`, breaking at spaces where it can. */
export function wrapLines(text: string, width: number, measure: (s: string) => number): string[] {
  const lines: string[] = []
  for (const paragraph of text.split('\n')) {
    let line = ''
    for (const word of paragraph.split(/(\s+)/)) {
      const candidate = line + word
      if (line && measure(candidate.trimEnd()) > width) {
        lines.push(line.trimEnd())
        line = word.trimStart()
      } else {
        line = candidate
      }
    }
    lines.push(line)
  }
  return lines
}

/** The height a box `width` wide needs for all of `text`'s lines. */
export function textHeight(text: string, width: number, style: TextStyle, measure: (s: string) => number): number {
  const lines = wrapLines(text, width - 4, measure)
  return Math.ceil(4 + lines.length * style.size * LINE_HEIGHT)
}

/** Measures text in `style` with Canvas 2D, as `renderText` draws it. */
export function canvasMeasure(style: TextStyle): (s: string) => number {
  const ctx = document.createElement('canvas').getContext('2d')!
  ctx.font = cssFont(style)
  return (s) => ctx.measureText(s).width
}

/** The box's pixels (RGBA rows), `width` × `height`. */
export function renderText(text: string, width: number, height: number, style: TextStyle): Uint8Array {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  if (style.background) {
    ctx.fillStyle = style.background
    ctx.fillRect(0, 0, width, height)
  }
  ctx.font = cssFont(style)
  ctx.fillStyle = style.color
  ctx.strokeStyle = style.color
  ctx.textBaseline = 'top'
  const lineHeight = style.size * LINE_HEIGHT
  const lines = wrapLines(text, width - 4, (s) => ctx.measureText(s).width)
  lines.forEach((line, i) => {
    const y = 2 + i * lineHeight
    ctx.fillText(line, 2, y)
    if (style.underline && line) {
      const w = ctx.measureText(line).width
      ctx.fillRect(2, Math.round(y + style.size * 1.05), w, Math.max(1, Math.round(style.size / 14)))
    }
  })
  return new Uint8Array(ctx.getImageData(0, 0, width, height).data.buffer)
}
