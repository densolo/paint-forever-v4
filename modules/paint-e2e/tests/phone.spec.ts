import { expect, test, type Page } from '@playwright/test'

// New pictures on a phone (paint-web canvas/pictureSize.ts).
test.use({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 })

const size = (page: Page) =>
  page.evaluate(() => {
    const c = document.querySelector<HTMLCanvasElement>('.page canvas')!
    return { width: c.width, height: c.height }
  })

async function expectFits(page: Page) {
  const picture = (await page.locator('.page').boundingBox())!
  const area = (await page.locator('.scroller').boundingBox())!
  expect(picture.x + picture.width).toBeLessThanOrEqual(area.x + area.width)
  expect(picture.y + picture.height).toBeLessThanOrEqual(area.y + area.height)
  expect(picture.width).toBeGreaterThan(area.width - 25)
  expect(picture.height).toBeGreaterThan(area.height - 45)
}

test('a new picture fills a phone and survives a reload in another window size', async ({ page }) => {
  await page.goto('./')
  await page.waitForFunction(() => 'paintForever' in window)
  await expectFits(page)
  const before = await size(page)
  expect(before.width).toBeGreaterThan(700)

  const area = (await page.locator('.page').boundingBox())!
  await page.touchscreen.tap(area.x + 100, area.y + 100)
  await expect.poll(() => page.evaluate(() => window.paintForever.getState().canUndo)).toBe(true)
  await page.screenshot({ path: test.info().outputPath('phone.png') })

  // The browser's bar came back; the picture must not change.
  await page.setViewportSize({ width: 390, height: 600 })
  await page.reload()
  await page.waitForFunction(() => 'paintForever' in window)
  expect(await size(page)).toEqual(before)
  expect(await page.evaluate(() => window.paintForever.getState().canUndo)).toBe(true)
  await expect(page.getByRole('slider', { name: 'Zoom' })).toHaveValue('2') // 50 %

  // File > New takes the window as it is now, at 50 % again.
  await page.getByRole('slider', { name: 'Zoom' }).fill('5')
  page.on('dialog', (d) => void d.accept())
  await page.getByRole('button', { name: 'File' }).click()
  await page.getByRole('menuitem', { name: 'New' }).click()
  await expect.poll(async () => (await size(page)).height).toBeLessThan(before.height)
  await expectFits(page)
})
