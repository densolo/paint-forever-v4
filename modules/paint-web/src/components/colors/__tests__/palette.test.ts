import { describe, expect, it } from 'vitest'
import { COLOR_GRID } from '../palette'

describe('COLOR_GRID', () => {
  it('is 10 full rows of 12 different colors, with white, black and the pure hues', () => {
    expect(COLOR_GRID.map((row) => row.length)).toEqual(Array(10).fill(12))
    const all = COLOR_GRID.flat()
    expect(new Set(all).size).toBe(120)
    for (const hex of all) expect(hex).toMatch(/^#[0-9a-f]{6}$/)
    for (const hex of ['#ffffff', '#000000', '#ff0000', '#00ff00', '#0000ff']) expect(all).toContain(hex)
  })
})
