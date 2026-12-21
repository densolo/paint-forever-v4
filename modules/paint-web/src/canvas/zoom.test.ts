import { describe, expect, it } from 'vitest'
import { DEFAULT_ZOOM, fitZoom, scrollToKeep, ZOOM_LEVELS, zoomIn, zoomOut, zoomScale, WheelZoom, WHEEL_ZOOM_STEP } from './zoom'

// Ported from ZoomTests.swift.
describe('zoom', () => {
  it('starts at 100 %', () => {
    expect(ZOOM_LEVELS[DEFAULT_ZOOM]).toBe(100)
    expect(zoomScale(DEFAULT_ZOOM)).toBe(1)
  })

  it('zooms in and out by one level', () => {
    expect(ZOOM_LEVELS[zoomIn(DEFAULT_ZOOM)]).toBe(200)
    expect(ZOOM_LEVELS[zoomOut(DEFAULT_ZOOM)]).toBe(50)
  })

  it('stops at the ends', () => {
    expect(zoomIn(ZOOM_LEVELS.length - 1)).toBe(ZOOM_LEVELS.length - 1)
    expect(zoomOut(0)).toBe(0)
    expect(zoomScale(0)).toBe(0.125)
    expect(zoomScale(99)).toBe(8)
  })

  it('fits a large image, but never zooms in past 100 %', () => {
    expect(ZOOM_LEVELS[fitZoom(4000, 3000, 1000, 800)]).toBe(25)
    expect(ZOOM_LEVELS[fitZoom(100, 100, 1000, 800)]).toBe(100)
  })

  it('keeps the point under the cursor in place', () => {
    // Image point (50, 40) at viewport (200, 100), zoomed to 200 %, 5 px margin.
    expect(scrollToKeep(50, 40, 200, 100, 2, 5)).toEqual({ left: 0, top: 0 })
    expect(scrollToKeep(500, 400, 200, 100, 2, 5)).toEqual({ left: 805, top: 705 })
  })
})

describe('WheelZoom', () => {
  it('steps once per mouse-wheel click', () => {
    const z = new WheelZoom()
    expect(z.step(-100, 0, 0)).toBe(1)
    expect(z.step(100, 0, 50)).toBe(-1)
    expect(z.step(4, 1, 100)).toBe(-1) // four lines (64 px)
  })

  it('sums a pinch of small events into a few steps', () => {
    const z = new WheelZoom()
    const steps = Array.from({ length: 40 }, (_, i) => z.step(-5, 0, i * 16)).filter((s) => s !== 0)
    expect(steps).toEqual(Array(Math.floor((40 * 5) / WHEEL_ZOOM_STEP)).fill(1))
  })

  it('forgets a leftover after a pause', () => {
    const z = new WheelZoom()
    expect(z.step(-30, 0, 0)).toBe(0)
    expect(z.step(-30, 0, 1000)).toBe(0)
    expect(z.step(-30, 0, 1010)).toBe(1)
  })
})
