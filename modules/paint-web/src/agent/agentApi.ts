/**
 * `window.paintForever`: a JavaScript API for AI agents (and scripts) that
 * can run code in the page, so they can draw precisely instead of clicking
 * and dragging. The docs are `public/api.md` (served at `/api.md`) and the
 * short reference in `help.ts` (returned by `help()`); keep both in step.
 *
 * Every call goes through the `Engine`'s ordinary actions, so it behaves
 * like the UI: the drawing appears on screen, each drawing call is one undo
 * step, and everything is logged and saved (it survives a reload). A drawing
 * call settles pending work, selects the tool it needs, draws, commits, and
 * puts the previously selected tool back. `color`, `size`, `outline` and
 * `fill` options change those settings the way the ribbon does.
 */
import { TRANSPARENT } from '../canvas/pixels/codec'
import { Brush, Engine, Rotation, Shape, Tool } from '../canvas/engine/engine'
import { encodePng } from '../canvas/pixels/files'
import { cssFont, DEFAULT_TEXT_STYLE, LINE_HEIGHT, renderText, wrapLines, type TextStyle } from '../canvas/pixels/textRaster'
import { pasteImage as pasteImageCommand } from '../components/commands/commands'
import { helpText } from './help'

export const API_VERSION = 1

/** A point in image pixels: `[x, y]` or `{ x, y }`. */
export type PointInput = [number, number] | { x: number; y: number }

export interface StrokeOptions {
  /** Color 1 for the stroke (stays selected), e.g. `#ff0000` or `red`. */
  color?: string
  /** Line or brush size in pixels (stays selected; brushes snap to their sizes). */
  size?: number
}

export interface ShapeOptions {
  /** Outline color (sets Color 1), or `false` for no outline. Omitted: the current Outline setting. */
  outline?: string | false
  /** Fill color (sets Color 2), or `false` for no fill. Omitted: the current Fill setting. */
  fill?: string | false
  /** Outline size in pixels. */
  size?: number
}

export interface TextOptions {
  /** Font size in image pixels (default 16). */
  size?: number
  /** CSS font family (default Calibri or a similar sans-serif). */
  family?: string
  bold?: boolean
  italic?: boolean
  underline?: boolean
  /** Text color (default Color 1). Doesn't change Color 1. */
  color?: string
  /** Box background color; omitted: transparent. */
  background?: string
  /** Box width in pixels: text wraps at it. Omitted: one line per `\n`, as wide as needed. */
  width?: number
}

export interface PasteOptions {
  /** Top-left corner (default 0, 0). */
  x?: number
  y?: number
  /** Size to scale the image to. Give one to keep the aspect ratio. */
  width?: number
  height?: number
  /** Leave the image floating and selected (the user can move it) instead of committing it. */
  keepSelected?: boolean
}

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export interface AgentState {
  version: number
  width: number
  height: number
  tool: string
  color1: string
  color2: string
  lineSize: number
  brushSize: number
  eraserSize: number
  brush: string
  shape: string
  outline: boolean
  fill: boolean
  hasSelection: boolean
  canUndo: boolean
  canRedo: boolean
}

export type PaintForeverApi = ReturnType<typeof createAgentApi>

declare global {
  interface Window {
    paintForever?: PaintForeverApi
  }
}

/** Puts the API on `window.paintForever`; returns a function that removes it. */
export function installAgentApi(engine: Engine): () => void {
  const api = createAgentApi(engine)
  window.paintForever = api
  console.info('Paint Forever: window.paintForever is available for scripts and AI agents. paintForever.help() for a reference; full docs in api.md next to this page.')
  return () => {
    if (window.paintForever === api) delete window.paintForever
  }
}

export function createAgentApi(engine: Engine) {
  /** Runs a drawing step with `tool` selected, commits it, and restores the previous tool. */
  function withTool<T>(select: () => void, body: () => T): T {
    engine.settle()
    const previous = engine.getState().tool
    try {
      select()
      const result = body()
      engine.settle()
      return result
    } finally {
      if (engine.getState().tool !== previous) engine.setTool(previous)
    }
  }

  function applyStroke(options: StrokeOptions | undefined, method: string): void {
    if (options?.color !== undefined) engine.setPrimaryColor(parseColor(options.color, method))
    if (options?.size !== undefined) engine.setSize(size(options.size, method))
  }

  /** Letters can't be transparent: a transparent Color 1 writes black. */
  function textColor(option: string | undefined): string {
    if (option === undefined) return engine.getState().primary === TRANSPARENT ? '#000000' : engine.getState().primary
    const color = parseColor(option, 'text')
    if (color === TRANSPARENT) throw new Error('paintForever.text: the text color can\'t be transparent')
    return color
  }

  function stroke(points: PointInput[], method: string, ticks = 0): void {
    const [first, ...rest] = pointList(points, method)
    engine.beginStroke(first.x, first.y, 0)
    for (let i = 0; i < ticks; i++) engine.tick()
    for (const p of rest) {
      engine.addPoint(p.x, p.y)
      for (let i = 0; i < ticks; i++) engine.tick()
    }
    const last = rest.at(-1) ?? first
    engine.endStroke(last.x, last.y)
  }

  return {
    version: API_VERSION,

    /** A short reference (plain text), or details on `topic` such as `'shape'`. The full docs are at `/api.md`. */
    help(topic?: string): string {
      return helpText(topic)
    },

    getState(): AgentState {
      const s = engine.getState()
      return {
        version: API_VERSION,
        width: s.width,
        height: s.height,
        tool: nameOf(Tool, s.tool),
        color1: s.primary,
        color2: s.secondary,
        lineSize: s.lineThickness,
        brushSize: s.brushThickness,
        eraserSize: s.eraserThickness,
        brush: nameOf(Brush, s.brush),
        shape: nameOf(Shape, s.shape),
        outline: s.outline,
        fill: s.fill,
        hasSelection: s.hasSelection,
        canUndo: s.canUndo,
        canRedo: s.canRedo,
      }
    },

    /** The image pixel at (x, y) as `[r, g, b, a]`. */
    getPixel(x: number, y: number): [number, number, number, number] {
      const px = int(x, 'getPixel', 'x')
      const py = int(y, 'getPixel', 'y')
      if (px < 0 || py < 0 || px >= engine.width || py >= engine.height) {
        throw new Error(`paintForever.getPixel: (${px}, ${py}) is outside the ${engine.width} × ${engine.height} image`)
      }
      const [r, g, b, a] = engine.copyImageRect(px, py, 1, 1)
      return [r, g, b, a]
    },

    /** The image (or a region of it) as a PNG data URL. Uncommitted work (a floating selection) is not included. */
    async getImage(region?: Partial<Box>): Promise<string> {
      const x = int(region?.x ?? 0, 'getImage', 'x')
      const y = int(region?.y ?? 0, 'getImage', 'y')
      const width = int(region?.width ?? engine.width - x, 'getImage', 'width')
      const height = int(region?.height ?? engine.height - y, 'getImage', 'height')
      if (width < 1 || height < 1) throw new Error('paintForever.getImage: the region is empty')
      const blob = await encodePng({ width, height, pixels: engine.copyImageRect(x, y, width, height) })
      return new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result as string)
        reader.onerror = () => reject(reader.error)
        reader.readAsDataURL(blob)
      })
    },

    /** A freehand pencil stroke through the points (1 px by default). */
    pencil(points: PointInput[], options?: StrokeOptions): void {
      withTool(() => engine.setTool(Tool.Pencil), () => {
        applyStroke(options, 'pencil')
        stroke(points, 'pencil')
      })
    },

    /** A brush stroke through the points. `style`: brush, calligraphy-1, calligraphy-2, airbrush, oil, crayon, marker, natural-pencil, watercolor. */
    brush(points: PointInput[], options?: StrokeOptions & { style?: string }): void {
      const style = options?.style === undefined ? engine.getState().brush : lookup(Brush, options.style, 'brush', 'brush style')
      withTool(() => engine.setBrush(style), () => {
        applyStroke(options, 'brush')
        stroke(points, 'brush', style === Brush.Airbrush ? 4 : 0)
      })
    },

    /** Erases along the points to Color 2 (white by default). */
    eraser(points: PointInput[], options?: { size?: number }): void {
      withTool(() => engine.setTool(Tool.Eraser), () => {
        if (options?.size !== undefined) engine.setSize(size(options.size, 'eraser'))
        stroke(points, 'eraser')
      })
    },

    /** A straight line from (x0, y0) to (x1, y1), both ends included. */
    line(x0: number, y0: number, x1: number, y1: number, options?: StrokeOptions): void {
      const points: PointInput[] = [
        [num(x0, 'line', 'x0'), num(y0, 'line', 'y0')],
        [num(x1, 'line', 'x1'), num(y1, 'line', 'y1')],
      ]
      withTool(() => engine.setTool(Tool.Line), () => {
        applyStroke(options, 'line')
        stroke(points, 'line')
      })
    },

    /**
     * A shape filling the box (x, y, width, height). `kind`: oval, rectangle,
     * rounded-rectangle, triangle, right-triangle, diamond, pentagon, hexagon,
     * arrow-right, arrow-left, arrow-up, arrow-down, star-4, star-5, star-6,
     * callout-rounded, callout-oval, callout-cloud.
     */
    shape(kind: string, x: number, y: number, width: number, height: number, options?: ShapeOptions): void {
      const shape = lookup(Shape, kind, 'shape', 'shape')
      const box = boxOf(x, y, width, height, 'shape')
      withTool(() => engine.setShape(shape), () => {
        if (options?.outline === false) engine.setOutline(false)
        else if (options?.outline !== undefined) {
          engine.setPrimaryColor(parseColor(options.outline, 'shape'))
          engine.setOutline(true)
        }
        if (options?.fill === false) engine.setFill(false)
        else if (options?.fill !== undefined) {
          engine.setSecondaryColor(parseColor(options.fill, 'shape'))
          engine.setFill(true)
        }
        const s = engine.getState()
        if (!s.outline && !s.fill) throw new Error('paintForever.shape: outline and fill are both off, so nothing would be drawn')
        if (options?.size !== undefined) engine.setSize(size(options.size, 'shape'))
        stroke([[box.x, box.y], [box.x + box.width - 1, box.y + box.height - 1]], 'shape')
      })
    },

    /** Fills the area of the same color around (x, y) with Color 1 (or `color`). */
    fill(x: number, y: number, options?: { color?: string }): void {
      const p: PointInput = [num(x, 'fill', 'x'), num(y, 'fill', 'y')]
      withTool(() => engine.setTool(Tool.Fill), () => {
        if (options?.color !== undefined) engine.setPrimaryColor(parseColor(options.color, 'fill'))
        stroke([p], 'fill')
      })
    },

    /** Text with its box's top-left at (x, y), as one undo step. Returns the box it used. */
    text(x: number, y: number, text: string, options?: TextOptions): Box {
      if (typeof text !== 'string' || text.length === 0) throw new Error('paintForever.text: text must be a non-empty string')
      const background = options?.background === undefined ? null : parseColor(options.background, 'text')
      const style: TextStyle = {
        ...DEFAULT_TEXT_STYLE,
        family: options?.family ?? DEFAULT_TEXT_STYLE.family,
        size: options?.size === undefined ? DEFAULT_TEXT_STYLE.size : size(options.size, 'text'),
        bold: options?.bold ?? false,
        italic: options?.italic ?? false,
        underline: options?.underline ?? false,
        color: textColor(options?.color),
        background: background === TRANSPARENT ? null : background,
      }
      const ctx = document.createElement('canvas').getContext('2d')!
      ctx.font = cssFont(style)
      const measure = (s: string) => ctx.measureText(s).width
      const width = options?.width === undefined
        ? Math.ceil(Math.max(...text.split('\n').map(measure))) + 6
        : size(options.width, 'text')
      const lines = wrapLines(text, width - 4, measure)
      const height = Math.ceil(lines.length * style.size * LINE_HEIGHT) + 4
      const box = { x: int(x, 'text', 'x'), y: int(y, 'text', 'y'), width, height }
      engine.settle()
      engine.stamp(box.x, box.y, width, height, renderText(text, width, height, style))
      return box
    },

    /**
     * Pastes an image from a URL, a data URL or a Blob. A paste larger than the
     * canvas enlarges the canvas first, as MS Paint does. Returns where it went.
     */
    async pasteImage(src: string | Blob, options?: PasteOptions): Promise<Box> {
      const blob = typeof src === 'string' ? await (await fetch(src)).blob() : src
      const bitmap = await createImageBitmap(blob)
      const ratio = bitmap.width / bitmap.height
      const width = options?.width !== undefined ? size(options.width, 'pasteImage')
        : options?.height !== undefined ? Math.max(1, Math.round(size(options.height, 'pasteImage') * ratio)) : bitmap.width
      const height = options?.height !== undefined ? size(options.height, 'pasteImage')
        : options?.width !== undefined ? Math.max(1, Math.round(width / ratio)) : bitmap.height
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')!
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(bitmap, 0, 0, width, height)
      bitmap.close()
      const pixels = new Uint8Array(ctx.getImageData(0, 0, width, height).data.buffer)
      const at = { x: int(options?.x ?? 0, 'pasteImage', 'x'), y: int(options?.y ?? 0, 'pasteImage', 'y') }
      engine.settle()
      const previous = engine.getState().tool
      pasteImageCommand(engine, { width, height, pixels }, at)
      const placed = { x: Math.max(0, Math.min(at.x, engine.width - width)), y: Math.max(0, Math.min(at.y, engine.height - height)), width, height }
      if (!options?.keepSelected) {
        engine.settle()
        if (engine.getState().tool !== previous) engine.setTool(previous)
      }
      return placed
    },

    /** Selects a rectangle (the rectangle selection tool stays selected). */
    select(x: number, y: number, width: number, height: number): void {
      const box = boxOf(x, y, width, height, 'select')
      engine.settle()
      engine.setTool(Tool.RectSelect)
      stroke([[box.x, box.y], [box.x + box.width, box.y + box.height]], 'select')
    },

    selectAll(): void {
      engine.selectAll()
    },

    /** Deletes the selection (fills it with Color 2). */
    deleteSelection(): void {
      engine.deleteSelection()
    },

    /** Crops the image to the selection. */
    crop(): void {
      engine.crop()
    },

    /** Rotates or flips the selection, or the whole image: right, left, 180, flip-vertical, flip-horizontal. */
    rotate(kind: string): void {
      const rotation = String(kind).toLowerCase() === '180' ? Rotation.Half : lookup(Rotation, kind, 'rotate', 'rotation')
      engine.rotate(rotation)
    },

    /** Changes the canvas size; new area is Color 2, content is kept at the top-left. */
    resizeCanvas(width: number, height: number): void {
      engine.setCanvasSize(size(width, 'resizeCanvas'), size(height, 'resizeCanvas'))
    },

    /** Starts a new white image (like File > New). This clears the undo history. */
    newImage(width = engine.width, height = engine.height): void {
      const w = size(width, 'newImage')
      const h = size(height, 'newImage')
      engine.loadImage(w, h, new Uint8Array(w * h * 4).fill(255))
    },

    undo(): void {
      engine.undo()
    },

    redo(): void {
      engine.redo()
    },
  }
}

// --- Argument checks: errors say what was expected, so an agent can fix the call.

function num(value: unknown, method: string, name: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`paintForever.${method}: ${name} must be a finite number, got ${JSON.stringify(value)}`)
  }
  return value
}

function int(value: unknown, method: string, name: string): number {
  return Math.round(num(value, method, name))
}

function size(value: unknown, method: string): number {
  const n = int(value, method, 'size')
  if (n < 1) throw new Error(`paintForever.${method}: sizes must be at least 1, got ${n}`)
  return n
}

function boxOf(x: number, y: number, width: number, height: number, method: string): Box {
  const box = { x: int(x, method, 'x'), y: int(y, method, 'y'), width: int(width, method, 'width'), height: int(height, method, 'height') }
  if (box.width < 1 || box.height < 1) throw new Error(`paintForever.${method}: width and height must be at least 1`)
  return box
}

function pointList(points: unknown, method: string): { x: number; y: number }[] {
  if (!Array.isArray(points) || points.length === 0) {
    throw new Error(`paintForever.${method}: points must be a non-empty array of [x, y] or {x, y}`)
  }
  return points.map((p, i) => {
    if (Array.isArray(p)) return { x: num(p[0], method, `points[${i}][0]`), y: num(p[1], method, `points[${i}][1]`) }
    if (p && typeof p === 'object') return { x: num((p as { x: unknown }).x, method, `points[${i}].x`), y: num((p as { y: unknown }).y, method, `points[${i}].y`) }
    throw new Error(`paintForever.${method}: points[${i}] must be [x, y] or {x, y}`)
  })
}

const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
const kebab = (s: string) => s.replace(/([a-z])([A-Z0-9])/g, '$1-$2').toLowerCase()
const enumNames = (e: object) => Object.keys(e).filter((k) => Number.isNaN(Number(k)))

/** An enum value from a name, ignoring case, spaces, dashes and underscores ("arrow-right", "ArrowRight"). */
function lookup<E extends Record<string, string | number>>(e: E, name: unknown, method: string, what: string): number {
  const match = typeof name === 'string' ? enumNames(e).find((k) => normalize(k) === normalize(name)) : undefined
  if (match === undefined) {
    throw new Error(`paintForever.${method}: unknown ${what} ${JSON.stringify(name)}; use one of ${enumNames(e).map(kebab).join(', ')}`)
  }
  return e[match] as number
}

function nameOf(e: object, value: number): string {
  const name = enumNames(e).find((k) => (e as Record<string, unknown>)[k] === value)
  return name === undefined ? String(value) : kebab(name)
}

/** Common CSS color names, so names work without a canvas too (the rest go through one). */
const COLOR_NAMES: Record<string, string> = {
  black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000', lime: '#00ff00', blue: '#0000ff',
  yellow: '#ffff00', orange: '#ffa500', purple: '#800080', pink: '#ffc0cb', brown: '#a52a2a',
  gray: '#808080', grey: '#808080', silver: '#c0c0c0', cyan: '#00ffff', aqua: '#00ffff',
  magenta: '#ff00ff', fuchsia: '#ff00ff', navy: '#000080', teal: '#008080', maroon: '#800000', olive: '#808000',
}

/** `#rrggbb` from `#rrggbb`, `rrggbb`, `#rgb` or a CSS color name; `transparent` stays. */
export function parseColor(value: unknown, method: string): string {
  if (typeof value === 'string') {
    const v = value.trim()
    if (v.toLowerCase() === TRANSPARENT) return TRANSPARENT
    const named = COLOR_NAMES[v.toLowerCase()]
    if (named) return named
    const long = /^#?([0-9a-f]{6})$/i.exec(v)
    if (long) return `#${long[1].toLowerCase()}`
    const short = /^#([0-9a-f]{3})$/i.exec(v)
    if (short) return `#${[...short[1]].map((c) => c + c).join('').toLowerCase()}`
    const ctx = typeof document !== 'undefined' && document.createElement ? document.createElement('canvas').getContext('2d') : null
    if (ctx) {
      for (const probe of ['#000001', '#000002']) {
        ctx.fillStyle = probe
        ctx.fillStyle = v
        if (ctx.fillStyle !== probe && /^#[0-9a-f]{6}$/.test(ctx.fillStyle)) return ctx.fillStyle
      }
    }
  }
  throw new Error(`paintForever.${method}: color ${JSON.stringify(value)} isn't understood; use #rrggbb, #rgb, an opaque CSS color name or transparent`)
}
