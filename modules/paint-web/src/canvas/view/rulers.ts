import { ZOOM_LEVELS } from './zoom'

/**
 * Tick marks for the rulers, following MS Paint (Swift's `RulerUtils`).
 *
 * Image coordinate n sits at `areaShift + n * scale - scroll` along the
 * ruler, so the ruler lines up with the canvas at any zoom and scroll.
 */

/** Space between the scroll area's corner and the canvas, in CSS pixels. */
export const AREA_SHIFT = 5

/** Tick step in image pixels for each zoom level in `ZOOM_LEVELS`. */
export const MARK_STEPS = [100, 50, 20, 10, 5, 2, 2, 2, 1, 1, 1] as const

export interface Mark {
  /** Distance along the ruler from its start. */
  position: number
  /** The image coordinate at this mark. */
  number: number
  /** Every tenth mark is long and labeled. */
  long: boolean
}

/** The marks visible on a ruler `length` CSS pixels long. */
export function rulerMarks(length: number, scroll: number, zoomIndex: number): Mark[] {
  const scale = ZOOM_LEVELS[zoomIndex] / 100
  const step = MARK_STEPS[zoomIndex]
  const spacing = step * scale
  // The first mark at or after the ruler's start; no negative coordinates.
  let index = Math.max(0, Math.ceil((scroll - AREA_SHIFT) / spacing))
  const marks: Mark[] = []
  for (;;) {
    const number = index * step
    const position = AREA_SHIFT + number * scale - scroll
    if (position > length) break
    if (position >= 0) marks.push({ position, number, long: number % (step * 10) === 0 })
    index += 1
  }
  return marks
}
