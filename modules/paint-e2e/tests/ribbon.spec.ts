import { expect, test } from '@playwright/test'
import { openCanvas } from './canvas'

// The ribbon folds groups in narrow windows, so nothing is cut off.
for (const width of [736, 744, 768, 820, 834, 960, 961, 1024, 1140, 1141, 1280]) {
  test(`the whole Home tab fits a window ${width} px wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await openCanvas(page)
    const box = await page.locator('.edit-colors').boundingBox()
    expect(box!.x + box!.width).toBeLessThanOrEqual(width)
    // Still fits with a wider font, as on Linux, Windows and Android.
    await page.addStyleTag({ content: '.ribbon { letter-spacing: 0.15px }' })
    const wide = await page.locator('.edit-colors').boundingBox()
    expect(wide!.x + wide!.width).toBeLessThanOrEqual(width)
  })
}

// Phones get the same ribbon, folded further.
for (const width of [320, 360, 390, 430, 735]) {
  test(`the phone ribbon fits a window ${width} px wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 })
    await openCanvas(page)
    await page.addStyleTag({ content: '.ribbon { letter-spacing: 0.15px }' })
    const inside = async (selector: string) => {
      for (const el of await page.locator(selector).all()) {
        const box = (await el.boundingBox())!
        expect(box.x).toBeGreaterThanOrEqual(0)
        expect(box.x + box.width).toBeLessThanOrEqual(width)
      }
    }
    await inside('.panel button')
    await inside('.status-bar button')
    await expect(page.locator('.status-tool')).toHaveText(/^Pencil/)
    for (const name of ['Edit', 'Brushes', 'Shapes', 'Size', 'More']) {
      await page.locator('.panel').getByRole('button', { name }).first().click()
      await inside('.panel .menu, .panel .menu button')
      await page.keyboard.press('Escape')
    }
  })
}

test('on a phone, the short palette and More pick colors', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 })
  const canvas = await openCanvas(page)
  await page.locator('.quick-colors').getByTitle('#ff0000').click()
  await canvas.drag(20, 40, 120, 40)
  await page.getByRole('button', { name: 'More' }).click()
  await page.locator('.colors-popup').getByTitle('#0000ff').click()
  await expect(page.locator('.colors-popup')).toHaveCount(0)
  await canvas.drag(20, 80, 120, 80)
  await expect.poll(() => canvas.pixel(70, 40)).toEqual([255, 0, 0, 255])
  await expect.poll(() => canvas.pixel(70, 80)).toEqual([0, 0, 255, 255])
})

test('folded groups keep their commands', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1100 })
  await openCanvas(page)
  await expect(page.getByRole('button', { name: 'Crop' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Image' }).click()
  await page.getByRole('button', { name: 'Select', exact: false }).click()
  await page.getByRole('menuitem', { name: 'Select all' }).click()
  await expect(page.locator('.overlay .frame')).toHaveCount(1)
})

test('the status bar names the active tool', async ({ page }) => {
  await openCanvas(page)
  const tool = page.locator('.status-tool')
  await expect(tool).toHaveText('Pencil: draws a free-form line')
  await page.getByRole('button', { name: 'Color picker' }).click()
  await expect(tool).toHaveText('Color picker: takes a color from the picture')
  // An upright iPad has room for the name only, and it isn't cut off.
  await page.setViewportSize({ width: 744, height: 1000 })
  await expect(page.locator('.status-hint')).toBeHidden()
  await expect(tool).toBeVisible()
  expect(await tool.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await page.screenshot({ path: test.info().outputPath('narrow.png') })
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.screenshot({ path: test.info().outputPath('wide.png') })
})
