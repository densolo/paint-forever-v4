import { describe, expect, it } from 'vitest'
import { flattenOnWhite } from '../files'

describe('flattenOnWhite', () => {
  it('puts transparent pixels on white for JPEG and keeps opaque ones', () => {
    const pixels = new Uint8Array([
      10, 20, 30, 255, // opaque: unchanged
      0, 0, 0, 0, // transparent: white
      0, 0, 0, 128, // half-transparent black: grey
    ])
    expect([...flattenOnWhite(pixels)]).toEqual([10, 20, 30, 255, 255, 255, 255, 255, 127, 127, 127, 255])
  })
})
