/** The ribbon's color palette (Swift's `ContentModel.colorLine1/2`). */
export const PALETTE: string[][] = [
  ['#000000', '#7f7f7f', '#7f1b1b', '#ff0000', '#ff8000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#800080'],
  ['#ffffff', '#c3c3c3', '#b27c5c', '#f5b3c8', '#f9c93b', '#eee3b4', '#bfe242', '#a5d7e9', '#7692bc', '#c6c0e5'],
]

/** The palette's colors for a phone's ribbon, the most used first: it shows
 * as many as fit in two rows, the rest under More. */
export const QUICK_COLORS: string[] = [
  '#000000', '#ffffff', '#ff0000', '#0000ff', '#00ff00', '#ffff00', '#ff8000', '#b27c5c', '#800080', '#f5b3c8',
  '#7f7f7f', '#a5d7e9', '#bfe242', '#f9c93b', '#7f1b1b', '#00ffff', '#c3c3c3', '#7692bc', '#eee3b4', '#c6c0e5',
]

/** Custom colors (Edit colors) fill the third row, newest first. */
export const CUSTOM_SLOTS = 10
