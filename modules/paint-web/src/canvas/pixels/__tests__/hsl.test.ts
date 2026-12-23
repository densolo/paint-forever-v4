import { describe, expect, it } from 'vitest'
import { PALETTE } from '../../../components/colors/palette'
import { hexToHsl, hslToHex, pickHue } from '../hsl'

describe('hsl', () => {
  it('converts the primary colors', () => {
    expect(hexToHsl('#ff0000')).toEqual({ h: 0, s: 1, l: 0.5 })
    expect(hexToHsl('#0000ff').h).toBeCloseTo(2 / 3)
    expect(hslToHex({ h: 1 / 3, s: 1, l: 0.5 })).toBe('#00ff00')
    expect(hslToHex({ h: 1, s: 1, l: 0.5 })).toBe('#ff0000')
  })

  it('gives every palette color back unchanged', () => {
    for (const hex of PALETTE.flat()) expect(hslToHex(hexToHsl(hex))).toBe(hex)
  })

  it('picks a visible color when starting from black or white', () => {
    expect(hslToHex(pickHue(hexToHsl('#000000'), 0, 1))).toBe('#ff0000')
    expect(hslToHex(pickHue(hexToHsl('#ffffff'), 0, 1))).toBe('#ff0000')
    expect(pickHue({ h: 0, s: 1, l: 0.3 }, 0.5, 1).l).toBe(0.3)
  })
})
