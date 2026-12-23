import { describe, expect, it } from 'vitest'
import { allTiles, tileAt, tileGrid, tilesTouching } from '../tiles'

describe('tiles', () => {
  it('covers an 800 x 600 image with 4 x 3 tiles, clipped at the edges', () => {
    expect(tileGrid(800, 600)).toEqual({ columns: 4, rows: 3 })
    const tiles = allTiles(800, 600)
    expect(tiles).toHaveLength(12)
    expect(tileAt(3, 800, 600)).toEqual({ index: 3, x: 768, y: 0, w: 32, h: 256 })
    expect(tileAt(11, 800, 600)).toEqual({ index: 11, x: 768, y: 512, w: 32, h: 88 })
    const area = tiles.reduce((n, t) => n + t.w * t.h, 0)
    expect(area).toBe(800 * 600)
  })

  it('finds the tiles a rectangle touches', () => {
    expect(tilesTouching({ x: 10, y: 10, w: 5, h: 5 }, 800, 600)).toEqual([0])
    expect(tilesTouching({ x: 250, y: 250, w: 10, h: 10 }, 800, 600)).toEqual([0, 1, 4, 5])
    expect(tilesTouching({ x: 0, y: 0, w: 800, h: 600 }, 800, 600)).toHaveLength(12)
    // Exactly one tile wide: the right edge is exclusive.
    expect(tilesTouching({ x: 0, y: 0, w: 256, h: 256 }, 800, 600)).toEqual([0])
  })
})
