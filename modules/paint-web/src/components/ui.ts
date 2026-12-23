import { TRANSPARENT } from '../canvas/pixels/codec'
import { DEFAULT_TEXT_STYLE, textHeight, type TextStyle } from '../canvas/pixels/textRaster'

/** Tools that live in the web layer: the core has no tool for them. */
export type UiTool = 'text' | 'magnifier' | null

/** View tab toggles. */
export interface ViewOptions {
  rulers: boolean
  gridlines: boolean
  statusBar: boolean
}

/** A text box being edited, in image coordinates. */
export interface TextBox {
  x: number
  y: number
  w: number
  h: number
  text: string
}

export { DEFAULT_TEXT_STYLE, type TextStyle }

/** A click with the text tool makes a box this size (Swift's TextInstrument). */
export const DEFAULT_TEXT_BOX = { w: 120, h: 30 }
/** A drag smaller than this still makes a box this size. */
export const MIN_TEXT_BOX = 20

/**
 * The box a text-tool drag from (x0, y0) to (x1, y1) makes: a click gets
 * the default size, a tiny drag the minimum, and the box stays inside the
 * image (ported from TextToolTests.swift).
 */
export function textBoxFor(x0: number, y0: number, x1: number, y1: number, width: number, height: number) {
  const click = Math.abs(x1 - x0) < 2 && Math.abs(y1 - y0) < 2
  let x = Math.floor(Math.min(x0, x1))
  let y = Math.floor(Math.min(y0, y1))
  let w = click ? DEFAULT_TEXT_BOX.w : Math.max(MIN_TEXT_BOX, Math.round(Math.abs(x1 - x0)))
  let h = click ? DEFAULT_TEXT_BOX.h : Math.max(MIN_TEXT_BOX, Math.round(Math.abs(y1 - y0)))
  x = Math.max(0, Math.min(x, width - 1))
  y = Math.max(0, Math.min(y, height - 1))
  w = Math.max(1, Math.min(w, width - x))
  h = Math.max(1, Math.min(h, height - y))
  return { x, y, w, h }
}

/**
 * The box grown downward to fit its text, as in Paint: wrapped lines make it
 * taller, never shorter than the box the user made, and never past the
 * image's bottom edge.
 */
export function fitTextBox(box: TextBox, style: TextStyle, imageHeight: number, measure: (s: string) => number): TextBox {
  const need = textHeight(box.text, box.w, style, measure)
  const h = Math.max(box.h, Math.min(need, imageHeight - box.y))
  return h === box.h ? box : { ...box, h }
}

/** The app's source code (the gear > About). */
export const REPO_URL = 'https://github.com/densolo/paint-forever-v4'

/** About's Send feedback. */
export const FEEDBACK_URL = `${REPO_URL}/issues/new`

/** Static pages in public/, next to the app (relative, so the copy under a path finds them too). Cloudflare and GitHub Pages serve clean URLs; the Vite dev server only .html. */
const page = (name: string) => `${import.meta.env.BASE_URL}${import.meta.env.DEV ? `${name}.html` : name}`

/** The help page. */
export const HELP_URL = page('help')

/** The web version's privacy policy (the Mac app's is `privacy`). */
export const PRIVACY_URL = page('privacy-web')

/** Opens the help page in a new tab (F1, and the Mac app's Help menu; the ? button is a plain link). */
export function openHelp(): void {
  window.open(HELP_URL, '_blank', 'noopener')
}

/** A color's CSS background: checkers for the transparent one. */
export function swatchBackground(color: string): string {
  return color === TRANSPARENT ? 'var(--checkers)' : color
}
