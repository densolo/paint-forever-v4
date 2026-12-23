import { describe, expect, it } from 'vitest'
import { cssFont, DEFAULT_TEXT_STYLE, wrapLines } from '../textRaster'

describe('wrapLines', () => {
  // One unit per character.
  const measure = (s: string) => s.length

  it('breaks at spaces to fit the width', () => {
    expect(wrapLines('hello big world', 9, measure)).toEqual(['hello big', 'world'])
  })

  it('keeps explicit line breaks', () => {
    expect(wrapLines('a\nb', 10, measure)).toEqual(['a', 'b'])
  })

  it('keeps a word longer than the width on its own line', () => {
    expect(wrapLines('tiny enormousword', 6, measure)).toEqual(['tiny', 'enormousword'])
  })
})

describe('cssFont', () => {
  it('builds the font shorthand', () => {
    expect(cssFont({ ...DEFAULT_TEXT_STYLE, bold: true, italic: true, size: 20, family: 'Arial' })).toBe('italic bold 20px Arial')
  })
})
