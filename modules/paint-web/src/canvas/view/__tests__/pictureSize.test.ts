import { describe, expect, it } from 'vitest'
import { phoneSize, startZoom } from '../pictureSize'
import { DEFAULT_ZOOM, zoomScale } from '../zoom'

describe('pictures on a phone', () => {
  it('a new one fits the window at its starting zoom', () => {
    for (const [w, h] of [[320, 560], [360, 640], [390, 664], [430, 800]]) {
      const size = phoneSize(w, h)
      const scale = zoomScale(startZoom(size.width, true, w))
      expect(scale).toBe(0.5)
      expect(size.width * scale).toBeLessThan(w)
      expect(size.width * scale).toBeGreaterThan(w - 25)
      expect(size.height * scale).toBeLessThan(h - 190)
    }
  })

  it('stays usable in a very low window', () => {
    expect(phoneSize(360, 150).height).toBe(200)
  })

  it('others start at 100 % unless 50 % makes them fit', () => {
    expect(startZoom(300, true, 390)).toBe(DEFAULT_ZOOM)
    expect(startZoom(4000, true, 390)).toBe(DEFAULT_ZOOM)
    expect(startZoom(800, false, 700)).toBe(DEFAULT_ZOOM) // a desktop window
  })
})
