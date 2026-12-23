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
  await page.getByRole('menuitem', { name: /^New(?! tab)/ }).click()
  await expect.poll(async () => (await size(page)).height).toBeLessThan(before.height)
  await expectFits(page)
})

test('Edit colors starts at the current color and adds a custom color', async ({ page }) => {
  await page.goto('./')
  await page.waitForFunction(() => 'paintForever' in window)
  const color = () => page.getByTitle(/^Color 1/).locator('.swatch').evaluate((el) => getComputedStyle(el).backgroundColor)
  const dialog = page.getByRole('dialog', { name: 'Edit colors' })
  const open = async () => {
    await page.getByRole('button', { name: 'More colors' }).click()
    await dialog.getByRole('tab', { name: 'Spectrum' }).click()
  }
  const fresh = () => dialog.locator('.new').evaluate((el) => getComputedStyle(el).backgroundColor)

  await page.locator('.quick-colors').getByTitle('#ff0000').click()
  await open()
  expect(await fresh()).toBe('rgb(255, 0, 0)')

  // Cancel keeps the color.
  const field = (await dialog.locator('.hue-field').boundingBox())!
  await page.touchscreen.tap(field.x + field.width * 0.66, field.y + 3)
  expect(await fresh()).not.toBe('rgb(255, 0, 0)')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  expect(await color()).toBe('rgb(255, 0, 0)')

  // From black, a tap in the field gives a color, not black; the bar darkens it.
  await page.locator('.quick-colors').getByTitle('#000000').click()
  await open()
  await page.touchscreen.tap(field.x + field.width * 0.66, field.y + 3)
  const bright = await fresh()
  expect(bright).not.toBe('rgb(0, 0, 0)')
  const bar = (await dialog.locator('.lum-bar').boundingBox())!
  await page.touchscreen.tap(bar.x + bar.width / 2, bar.y + bar.height * 0.75)
  const dark = await fresh()
  expect(dark).not.toBe(bright)
  await dialog.getByRole('button', { name: 'OK' }).click()
  await expect(dialog).toHaveCount(0)
  expect(await color()).toBe(dark)

  // The ribbon's last row has it too, also after a reload.
  const custom = page.locator('.quick-colors .custom')
  await page.reload()
  await page.waitForFunction(() => 'paintForever' in window)
  await expect(custom).toHaveCount(2)
  await expect(custom.last()).toBeDisabled()
  await page.locator('.quick-colors').getByTitle('#0000ff').click()
  await custom.first().click()
  expect(await color()).toBe(dark)
  await page.screenshot({ path: test.info().outputPath('phone-custom.png') })

  // The new custom color, and any palette color, is one tap in the window.
  await page.locator('.quick-colors').getByTitle('#ff0000').click()
  await open()
  await dialog.locator('.palette-row').last().locator('.swatch:enabled').click()
  await expect(dialog).toHaveCount(0)
  expect(await color()).toBe(dark)
  await open()
  await page.screenshot({ path: test.info().outputPath('colors.png') })
  await dialog.locator('.palette').getByTitle('#7692bc').click()
  expect(await color()).toBe('rgb(118, 146, 188)')

  // The palette's colors join the last row too, in the ribbon and the window.
  await expect(custom.first()).toHaveAttribute('title', '#7692bc')
  await expect(custom.last()).toBeEnabled()
  await page.getByRole('button', { name: 'More colors' }).click()
  await expect(dialog.locator('.palette-row').last().locator('.swatch').first()).toHaveAttribute('title', '#7692bc')
})

test('the color grid fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 520 })
  await page.goto('./')
  await page.waitForFunction(() => 'paintForever' in window)
  await page.getByRole('button', { name: 'More colors' }).click()
  const box = (await page.getByRole('dialog', { name: 'Edit colors' }).boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(320)
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.y + box.height).toBeLessThanOrEqual(520)
  await page.setViewportSize({ width: 360, height: 620 })
  await page.screenshot({ path: test.info().outputPath('phone-grid.png') })

  // The longest code is readable in the Spectrum tab, and nothing overlaps.
  const dialog = page.getByRole('dialog', { name: 'Edit colors' })
  await dialog.getByRole('tab', { name: 'Spectrum' }).click()
  await dialog.getByRole('combobox').selectOption('HSL')
  await page.setViewportSize({ width: 320, height: 520 })
  await dialog.getByRole('textbox').fill('hsl(210, 100%, 100%)')
  expect(await dialog.getByRole('textbox').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
  const code = (await dialog.locator('.color-code').boundingBox())!
  const ok = (await dialog.getByRole('button', { name: 'OK' }).boundingBox())!
  expect(code.y + code.height).toBeLessThanOrEqual(ok.y)
  await page.screenshot({ path: test.info().outputPath('phone-code.png') })
})
