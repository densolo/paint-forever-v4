/** Image tiles: the unit of image persistence. */

export const TILE_SIZE = 256

export interface Tile {
  index: number
  x: number
  y: number
  w: number
  h: number
}

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** Tiles per row and per column for an image. */
export function tileGrid(width: number, height: number, size = TILE_SIZE) {
  return { columns: Math.ceil(width / size), rows: Math.ceil(height / size) }
}

/** The tile with the given index; edge tiles are clipped to the image. */
export function tileAt(index: number, width: number, height: number, size = TILE_SIZE): Tile {
  const { columns } = tileGrid(width, height, size)
  const x = (index % columns) * size
  const y = Math.floor(index / columns) * size
  return { index, x, y, w: Math.min(size, width - x), h: Math.min(size, height - y) }
}

/** Every tile of the image. */
export function allTiles(width: number, height: number, size = TILE_SIZE): Tile[] {
  const { columns, rows } = tileGrid(width, height, size)
  return Array.from({ length: columns * rows }, (_, i) => tileAt(i, width, height, size))
}

/** The indexes of the tiles a rectangle touches. */
export function tilesTouching(rect: Rect, width: number, height: number, size = TILE_SIZE): number[] {
  const { columns } = tileGrid(width, height, size)
  const x0 = Math.max(0, Math.floor(rect.x / size))
  const y0 = Math.max(0, Math.floor(rect.y / size))
  const x1 = Math.min(columns - 1, Math.floor((rect.x + rect.w - 1) / size))
  const y1 = Math.min(Math.ceil(height / size) - 1, Math.floor((rect.y + rect.h - 1) / size))
  const indexes: number[] = []
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) indexes.push(ty * columns + tx)
  }
  return indexes
}
