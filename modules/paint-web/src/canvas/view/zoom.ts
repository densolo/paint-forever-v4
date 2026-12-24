/**
 * Zoom levels and steps (Swift's `AppConstants.ZoomLevels` and the View tab's
 * zoom in / out). The canvas is drawn at `scale` CSS pixels per image pixel.
 */

/** Percentages, as in MS Paint's status bar slider. */
export const ZOOM_LEVELS = [12.5, 25, 50, 100, 200, 300, 400, 500, 600, 700, 800] as const

/** The index of 100 %. */
export const DEFAULT_ZOOM = 3

/** CSS pixels per image pixel at a zoom index. */
export function zoomScale(index: number): number {
  return ZOOM_LEVELS[clampZoom(index)] / 100
}

/**
 * Image pixels between gridlines, as measured in Windows 11 Paint: every pixel
 * from 400 %, below that the smallest step whose lines are at least 10 points
 * apart. On a phone's small screen single pixels need 800 %.
 */
export function gridStep(scale: number, phone = false): number {
  if (scale >= (phone ? 8 : 4)) return 1
  if (scale >= 2) return 5
  if (scale >= 1) return 10
  if (scale >= 0.5) return 20
  return scale >= 0.25 ? 50 : 100
}

export function clampZoom(index: number): number {
  return Math.min(ZOOM_LEVELS.length - 1, Math.max(0, Math.round(index)))
}

export function zoomIn(index: number): number {
  return clampZoom(index + 1)
}

export function zoomOut(index: number): number {
  return clampZoom(index - 1)
}

/** The zoom index whose scale fits `width` × `height` inside the viewport. */
export function fitZoom(width: number, height: number, viewWidth: number, viewHeight: number): number {
  let best = 0
  for (let i = 0; i < ZOOM_LEVELS.length; i++) {
    const s = ZOOM_LEVELS[i] / 100
    if (width * s <= viewWidth && height * s <= viewHeight) best = i
  }
  return Math.min(best, DEFAULT_ZOOM)
}

/**
 * The scroll position that keeps image point (`x`, `y`) under the same
 * viewport point (`vx`, `vy`) after a zoom change. `margin` is the space
 * between the scroll area's corner and the canvas.
 */
export function scrollToKeep(x: number, y: number, vx: number, vy: number, scale: number, margin: number) {
  return { left: Math.max(0, margin + x * scale - vx), top: Math.max(0, margin + y * scale - vy) }
}

/** The first whole image pixel visible in the work area scrolled to `left`, `top`: where Paste puts an image. */
export function visibleCorner(left: number, top: number, scale: number, margin: number) {
  const first = (scroll: number) => Math.ceil(Math.max(0, scroll - margin) / scale)
  return { x: first(left), y: first(top) }
}

/**
 * The zoom index for a pinch that started at index `start` and has spread the
 * fingers by `ratio` since; `current` is the index now. It steps halfway to
 * the next level, plus a little, so fingers resting there don't flicker
 * between two levels.
 */
export function pinchZoom(start: number, current: number, ratio: number): number {
  const target = zoomScale(start) * ratio
  const halfway = (a: number, b: number) => Math.sqrt(zoomScale(a) * zoomScale(b))
  const slack = 1.03
  let index = clampZoom(current)
  while (index < ZOOM_LEVELS.length - 1 && target > halfway(index, index + 1) * slack) index++
  while (index > 0 && target < halfway(index, index - 1) / slack) index--
  return index
}

/** Wheel distance (CSS pixels) per zoom step: about one mouse-wheel click, or a short pinch. */
export const WHEEL_ZOOM_STEP = 50

/**
 * Turns Ctrl/⌘ + wheel events into zoom steps. A trackpad pinch arrives as a
 * stream of small wheel events (often dozens per pinch), so stepping on every
 * event jumped straight to the largest zoom; this adds them up and steps once
 * per `WHEEL_ZOOM_STEP`. A pause resets the sum, so leftovers don't carry over.
 */
export class WheelZoom {
  private sum = 0
  private last = 0

  /** -1 (zoom out), 0 or +1 (zoom in) for one wheel event. */
  step(deltaY: number, deltaMode: number, now: number): -1 | 0 | 1 {
    if (now - this.last > 300) this.sum = 0
    this.last = now
    // Lines and pages (Firefox, some mice) into pixels.
    this.sum += deltaY * (deltaMode === 1 ? 16 : deltaMode === 2 ? 800 : 1)
    if (Math.abs(this.sum) < WHEEL_ZOOM_STEP) return 0
    const dir = this.sum < 0 ? 1 : -1
    this.sum = 0
    return dir
  }
}
