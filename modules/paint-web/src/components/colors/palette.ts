import { hslToHex } from '../../canvas/pixels/hsl'

/** The ribbon's color palette (Swift's `ContentModel.colorLine1/2`). */
export const PALETTE: string[][] = [
  ['#000000', '#7f7f7f', '#7f1b1b', '#ff0000', '#ff8000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#800080'],
  ['#ffffff', '#c3c3c3', '#b27c5c', '#f5b3c8', '#f9c93b', '#eee3b4', '#bfe242', '#a5d7e9', '#7692bc', '#c6c0e5'],
]

/** The palette's colors for a phone's ribbon, the most used first: two rows of
 * a 3 × 3 grid. The last row has the newest custom colors and the color
 * circle, which opens Edit colors. */
export const QUICK_COLORS: string[] = [
  '#000000', '#ffffff', '#ff0000', '#0000ff', '#00ff00', '#f9c93b',
]

/** The custom colors next to the color circle there. */
export const QUICK_CUSTOM_SLOTS = 2

/** Custom colors (Edit colors) fill the third row, newest first. */
export const CUSTOM_SLOTS = 10

const GRID_COLUMNS = 12
const GRID_LIGHTNESS = [0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.12]

/** The Grid tab of Edit colors: white to black, then 12 hues from light to dark. */
export const COLOR_GRID: string[][] = [
  Array.from({ length: GRID_COLUMNS }, (_, i) => hslToHex({ h: 0, s: 0, l: 1 - i / (GRID_COLUMNS - 1) })),
  ...GRID_LIGHTNESS.map((l) => Array.from({ length: GRID_COLUMNS }, (_, i) => hslToHex({ h: i / GRID_COLUMNS, s: 1, l }))),
]
