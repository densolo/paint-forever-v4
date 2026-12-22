/** The ribbon's color palette (Swift's `ContentModel.colorLine1/2`). */
export const PALETTE: string[][] = [
  ['#000000', '#7f7f7f', '#7f1b1b', '#ff0000', '#ff8000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#800080'],
  ['#ffffff', '#c3c3c3', '#b27c5c', '#f5b3c8', '#f9c93b', '#eee3b4', '#bfe242', '#a5d7e9', '#7692bc', '#c6c0e5'],
]

/** The palette's colors for a phone's ribbon, the most used first: a 3 × 3 grid
 * with the color circle last, which opens the full palette. */
export const QUICK_COLORS: string[] = [
  '#000000', '#ffffff', '#ff0000', '#0000ff', '#00ff00', '#ffff00', '#ff8000', '#b27c5c',
]

/** Custom colors (Edit colors) fill the third row, newest first. */
export const CUSTOM_SLOTS = 10
