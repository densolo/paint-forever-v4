import { expect, test } from 'vitest'
import { resizeCursor } from '../resizeCursor'

test('the pointer follows the direction, the same both ways', () => {
  for (const [dx, dy, cursor] of [
    [10, 0, 'ew-resize'], [10, 3, 'ew-resize'],
    [10, 10, 'nwse-resize'], [10, 20, 'nwse-resize'],
    [0, 10, 'ns-resize'], [-3, 10, 'ns-resize'],
    [-10, 10, 'nesw-resize'],
  ] as const) {
    expect(resizeCursor(dx, dy)).toBe(cursor)
    expect(resizeCursor(-dx, -dy)).toBe(cursor)
  }
})
