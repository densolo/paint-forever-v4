import { describe, expect, it } from 'vitest'
import { COLOR_GRID, PALETTE } from '../../../components/colors/palette'
import { formatColor, parseColor } from '../colorCode'

describe('formatColor', () => {
  it('writes each format', () => {
    expect(formatColor('#ff8000', 'HEX')).toBe('#ff8000')
    expect(formatColor('#ff8000', 'RGB')).toBe('rgb(255, 128, 0)')
    expect(formatColor('#ff8000', 'HSL')).toBe('hsl(30, 100%, 50%)')
    expect(formatColor('#ff8000', 'HSV')).toBe('hsv(30, 100%, 100%)')
    expect(formatColor('#800080', 'HSV')).toBe('hsv(300, 100%, 50%)')
    expect(formatColor('#000000', 'HSV')).toBe('hsv(0, 0%, 0%)')
    expect(formatColor('#ffffff', 'HSV')).toBe('hsv(0, 0%, 100%)')
  })
})

describe('parseColor', () => {
  it('reads every notation', () => {
    for (const text of ['#ff8000', 'FF8000', ' #FF8000; ', '0xff8000', '#ff8000cc', 'rgb(255, 128, 0)', 'rgb(255 128 0)', 'rgba(255,128,0,0.5)', 'rgb(255 128 0 / 50%)', 'RGB (255, 128, 0)', '255, 128, 0', '255 128 0', 'hsl(30.1, 100%, 50%)', 'hsv(30.1, 100%, 100%)', 'hsb(390.1deg 100 100)'])
      expect(parseColor(text), text).toBe('#ff8000')
    expect(parseColor('#f80')).toBe('#ff8800')
    expect(parseColor('rgb(100%, 0%, 0%)')).toBe('#ff0000')
    expect(parseColor('hsv(0, 0%, 100%)')).toBe('#ffffff')
    expect(parseColor('hsv(200, 50%, 0%)')).toBe('#000000')
  })

  it('refuses anything else', () => {
    for (const text of ['', '#', '#ff80', '#ff800', 'orange juice', 'rgb(255, 128)', 'rgb(256, 0, 0)', '1 2', '1 2 3 4', 'hsl(30, 120%, 50%)', 'rgb(1, x, 2)', 'cmyk(1, 2, 3, 4)'])
      expect(parseColor(text), text).toBe(text === '#ff80' ? '#ffff88' : null)
  })

  it('gives HEX and RGB codes back exactly, HSL and HSV within their rounding', () => {
    for (const hex of [...PALETTE.flat(), ...COLOR_GRID.flat()]) {
      expect(parseColor(formatColor(hex, 'HEX'))).toBe(hex)
      expect(parseColor(formatColor(hex, 'RGB'))).toBe(hex)
      for (const format of ['HSL', 'HSV'] as const) {
        const back = parseColor(formatColor(hex, format))!
        for (const i of [1, 3, 5]) expect(Math.abs(parseInt(back.slice(i, i + 2), 16) - parseInt(hex.slice(i, i + 2), 16))).toBeLessThanOrEqual(5)
      }
    }
  })
})
