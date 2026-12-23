import { expect, type Page } from '@playwright/test'

/** The page API the app installs for scripts (see paint-web `public/api.md`). */
interface PaintApi {
  newImage(width: number, height: number): void
  fill(x: number, y: number, options?: { color?: string }): void
  getPixel(x: number, y: number): [number, number, number, number]
  getState(): { tool: string; color1: string; color2: string; canUndo: boolean; width: number }
  undo(): void
  // Drawing calls the gallery uses (see paint-web public/api.md for all options).
  pencil(points: number[][], options?: { color?: string; size?: number }): void
  brush(points: number[][], options?: { style?: string; color?: string; size?: number }): void
  line(x1: number, y1: number, x2: number, y2: number, options?: { color?: string; size?: number }): void
  eraser(points: number[][], options?: { size?: number }): void
  shape(kind: string, x: number, y: number, width: number, height: number, options?: { outline?: string | false; fill?: string | false; size?: number }): void
  text(x: number, y: number, text: string, options?: Record<string, unknown>): void
}

declare global {
  interface Window {
    paintForever: PaintApi
  }
}

/** Opens the app on a fresh white image of the given size, Pencil selected. */
export async function openCanvas(page: Page, width = 400, height = 300): Promise<Canvas> {
  await page.goto('./')
  await page.waitForFunction(() => 'paintForever' in window)
  await page.evaluate(([w, h]) => window.paintForever.newImage(w, h), [width, height])
  await page.getByRole('button', { name: 'Pencil', exact: true }).click()
  await expect.poll(() => page.evaluate(() => window.paintForever.getState().tool)).toBe('pencil')
  const box = await page.locator('.page').boundingBox()
  if (!box) throw new Error('canvas not visible')
  return new Canvas(page, box.x, box.y)
}

/** Image coordinates on the canvas at 100 % zoom, and pixel reads. */
export class Canvas {
  constructor(
    readonly page: Page,
    private readonly left: number,
    private readonly top: number,
  ) {}

  /** Viewport coordinates of image pixel (x, y)'s center. */
  at(x: number, y: number): [number, number] {
    return [this.left + x + 0.5, this.top + y + 0.5]
  }

  async move(x: number, y: number, steps = 8): Promise<void> {
    await this.page.mouse.move(...this.at(x, y), { steps })
  }

  /** Presses at (x0, y0), drags to (x1, y1), releases. */
  async drag(x0: number, y0: number, x1: number, y1: number, button: 'left' | 'right' = 'left'): Promise<void> {
    await this.move(x0, y0, 1)
    await this.page.mouse.down({ button })
    await this.move(x1, y1)
    await this.page.mouse.up({ button })
  }

  async click(x: number, y: number): Promise<void> {
    await this.move(x, y, 1)
    await this.page.mouse.down()
    await this.page.mouse.up()
  }

  pixel(x: number, y: number): Promise<[number, number, number, number]> {
    return this.page.evaluate(([px, py]) => window.paintForever.getPixel(px, py), [x, y])
  }

  /** Whether a dark pixel lies within one pixel of (x, y) (mouse positions can round either way). */
  async darkNear(x: number, y: number): Promise<boolean> {
    return this.page.evaluate(([px, py]) => {
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const [r, g, b] = window.paintForever.getPixel(px + dx, py + dy)
          if (r + g + b < 3 * 128) return true
        }
      return false
    }, [x, y])
  }

  canUndo(): Promise<boolean> {
    return this.page.evaluate(() => window.paintForever.getState().canUndo)
  }
}
