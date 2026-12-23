import { describe, expect, it } from 'vitest'
import { AREA_SHIFT, rulerMarks } from '../rulers'
import { DEFAULT_ZOOM } from '../zoom'

// Ported from the Swift ruler tests (RulerUtils).
describe('rulerMarks', () => {
  it('marks every 10 px at 100 %, labeling every 100', () => {
    const marks = rulerMarks(205, 0, DEFAULT_ZOOM)
    expect(marks.map((m) => m.number)).toEqual([0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 170, 180, 190, 200])
    expect(marks[0].position).toBe(AREA_SHIFT)
    expect(marks.filter((m) => m.long).map((m) => m.number)).toEqual([0, 100, 200])
  })

  it('follows the scroll position', () => {
    const marks = rulerMarks(50, 100, DEFAULT_ZOOM)
    expect(marks[0]).toEqual({ position: 5, number: 100, long: true })
  })

  it('uses finer steps when zoomed in', () => {
    // 800 %: a mark per pixel, 8 CSS pixels apart.
    const marks = rulerMarks(30, 0, 10)
    expect(marks.map((m) => m.position)).toEqual([5, 13, 21, 29])
    expect(marks.map((m) => m.number)).toEqual([0, 1, 2, 3])
  })

  it('uses coarser steps when zoomed out', () => {
    // 12.5 %: a mark every 100 image pixels, 12.5 CSS pixels apart.
    const marks = rulerMarks(40, 0, 0)
    expect(marks.map((m) => m.number)).toEqual([0, 100, 200])
  })
})
