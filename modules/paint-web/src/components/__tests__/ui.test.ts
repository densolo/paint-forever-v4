import { describe, expect, it } from 'vitest'
import { DEFAULT_TEXT_STYLE, fitTextBox, textBoxFor } from '../ui'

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

describe('fitTextBox', () => {
  // 10 px per character; size 16 → 20 px lines, plus 4 px of padding.
  const measure = (s: string) => s.length * 10
  const style = { ...DEFAULT_TEXT_STYLE, size: 16 }
  const box = { x: 10, y: 20, w: 124, h: 30, text: '' }

  it('keeps the box when the text fits', () => {
    const one = { ...box, text: 'Hello' }
    expect(fitTextBox(one, style, 600, measure)).toBe(one)
  })

  it('grows downward as the text wraps', () => {
    expect(fitTextBox({ ...box, text: 'Hello from TestFlight' }, style, 600, measure).h).toBe(44)
    expect(fitTextBox({ ...box, text: 'one\ntwo\nthree' }, style, 600, measure).h).toBe(64)
  })

  it('never shrinks below the box the user made', () => {
    expect(fitTextBox({ ...box, h: 100, text: 'Hi' }, style, 600, measure).h).toBe(100)
  })

  it('stops at the bottom edge of the image', () => {
    expect(fitTextBox({ ...box, text: 'a\nb\nc\nd\ne' }, style, 70, measure).h).toBe(50)
  })
})
