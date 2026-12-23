import { describe, expect, it } from 'vitest'
import { colorToRgba, rgbaToColor } from '../codec'

describe('drawing colors with alpha', () => {
  it('convert both ways', () => {
    for (const color of ['#ff8000', '#000000', 'transparent']) expect(rgbaToColor(...colorToRgba(color))).toBe(color)
  })

  it('are opaque in call logs written before transparency', () => {
    expect(rgbaToColor(0, 0, 0)).toBe('#000000')
  })
})
