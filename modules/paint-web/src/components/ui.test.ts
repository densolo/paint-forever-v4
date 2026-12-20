import { describe, expect, it } from 'vitest'
import { textBoxFor } from './ui'

// Ported from TextToolTests.swift (a 100 x 100 image unless noted).
describe('textBoxFor', () => {
  it('a click creates a default-size box', () => {
    expect(textBoxFor(10, 20, 10, 20, 300, 100)).toEqual({ x: 10, y: 20, w: 120, h: 30 })
  })

  it('the box is clamped to the right edge', () => {
    expect(textBoxFor(10, 20, 10, 20, 100, 100)).toEqual({ x: 10, y: 20, w: 90, h: 30 })
  })

  it('a tiny drag creates a minimum-size box', () => {
    expect(textBoxFor(10, 20, 12, 22, 100, 100)).toEqual({ x: 10, y: 20, w: 20, h: 20 })
  })

  it('a drag sets the box', () => {
    expect(textBoxFor(90, 60, 10, 20, 100, 100)).toEqual({ x: 10, y: 20, w: 80, h: 40 })
  })
})
