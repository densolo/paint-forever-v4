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
