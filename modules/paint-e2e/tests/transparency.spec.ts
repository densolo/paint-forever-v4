import { expect, test, type Page } from '@playwright/test'
import { openCanvas } from './canvas'

// Drawing with the transparent color (paint-wasm layer.rs, paint-web renderer.ts).
const pixel = (page: Page, x: number, y: number) => page.evaluate(([px, py]) => window.paintForever.getPixel(px, py), [x, y])
/** What the image canvas shows, committed or not. */
const shown = (page: Page, x: number, y: number) =>
  page.evaluate(([px, py]) => [...document.querySelector<HTMLCanvasElement>('.page canvas')!.getContext('2d')!.getImageData(px, py, 1, 1).data], [x, y])

async function pickTransparent(page: Page, slot: 1 | 2) {
  await page.getByTitle(new RegExp(`^Color ${slot}`)).click()
  await page.getByRole('button', { name: 'Edit colors' }).click()
  await page.getByRole('dialog', { name: 'Edit colors' }).getByRole('button', { name: 'Transparent' }).click()
}

test('one Fill tap makes a new picture transparent, and it survives a reload', async ({ page }) => {
  await openCanvas(page)
  await pickTransparent(page, 1)
  expect(await page.evaluate(() => window.paintForever.getState().color1)).toBe('transparent')
  await page.getByRole('button', { name: 'Fill with color' }).click()
  const box = (await page.locator('.page').boundingBox())!
  await page.mouse.click(box.x + 50, box.y + 50)
  expect(await pixel(page, 300, 200)).toEqual([0, 0, 0, 0])
  await page.reload()
  await page.waitForFunction(() => 'paintForever' in window)
  expect(await pixel(page, 300, 200)).toEqual([0, 0, 0, 0])
  expect(await page.evaluate(() => window.paintForever.getState().color1)).toBe('transparent')
})

test('the eraser shows the hole while it erases', async ({ page }) => {
  await openCanvas(page)
  await pickTransparent(page, 2)
  await page.getByRole('button', { name: 'Eraser' }).click()
  const box = (await page.locator('.page').boundingBox())!
  await page.mouse.move(box.x + 50, box.y + 50)
  await page.mouse.down()
  await page.mouse.move(box.x + 150, box.y + 50, { steps: 5 })
  await expect.poll(() => shown(page, 100, 50)).toEqual([0, 0, 0, 0])
  expect(await pixel(page, 100, 50)).toEqual([255, 255, 255, 255])
  await page.mouse.up()
  expect(await pixel(page, 100, 50)).toEqual([0, 0, 0, 0])
  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(() => shown(page, 100, 50)).toEqual([255, 255, 255, 255])

  // For the eye: a picture with holes on the checkers.
  await page.evaluate(() => {
    const pf = window.paintForever
    pf.shape('oval', 200, 100, 300, 220, { fill: '#ffff00', size: 5 })
    pf.fill(5, 5, { color: 'transparent' })
    pf.brush([[250, 160], [450, 260]], { style: 'brush', size: 8 })
    pf.brush([[250, 260], [450, 160]], { style: 'crayon', size: 30 })
  })
  await page.screenshot({ path: test.info().outputPath('checkers.png') })
})
