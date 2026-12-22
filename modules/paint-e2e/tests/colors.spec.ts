import { expect, test, type Page } from '@playwright/test'

// The Edit colors window (paint-web EditColorsDialog.tsx) with a mouse.
const color = (page: Page, slot: 1 | 2) =>
  page.getByTitle(new RegExp(`^Color ${slot}`)).locator('.swatch').evaluate((el) => getComputedStyle(el).backgroundColor)

test('Edit colors: one click in the grid sets the color and keeps it as a custom one', async ({ page }) => {
  await page.goto('./')
  await page.waitForFunction(() => 'paintForever' in window)
  const dialog = page.getByRole('dialog', { name: 'Edit colors' })
  const open = () => page.getByRole('button', { name: 'Edit colors' }).click()
  const custom = page.locator('.panel .palette-row').last().locator('.swatch:enabled')

  await open()
  await expect(dialog.getByRole('tab', { name: 'Grid' })).toHaveAttribute('aria-selected', 'true')
  await page.screenshot({ path: test.info().outputPath('grid.png') })
  const height = (await dialog.boundingBox())!.height
  await dialog.locator('.color-grid').getByTitle('#ff9999').click()
  await expect(dialog).toHaveCount(0)
  expect(await color(page, 1)).toBe('rgb(255, 153, 153)')
  await expect(custom).toHaveCount(1)

  // It survives a reload.
  await page.reload()
  await page.waitForFunction(() => 'paintForever' in window)
  await expect(custom).toHaveCount(1)
  await expect(custom).toHaveAttribute('title', '#ff9999')

  // A color the palette has joins the row too; Color 2 can be set as well.
  await page.getByTitle(/^Color 2/).click()
  await open()
  await dialog.locator('.color-grid').getByTitle('#0000ff').click()
  expect(await color(page, 2)).toBe('rgb(0, 0, 255)')
  expect(await color(page, 1)).toBe('rgb(255, 153, 153)')
  await expect(custom).toHaveCount(2)
  await expect(custom.first()).toHaveAttribute('title', '#0000ff')

  // The window stays the same size between tabs and opens on the last one used.
  await open()
  await dialog.getByRole('tab', { name: 'Spectrum' }).click()
  expect((await dialog.boundingBox())!.height).toBe(height)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await open()
  await expect(dialog.getByRole('tab', { name: 'Spectrum' })).toHaveAttribute('aria-selected', 'true')
})

test('shortcuts leave the picture alone while Edit colors is open', async ({ page }) => {
  await page.goto('./')
  await page.waitForFunction(() => 'paintForever' in window)
  await page.evaluate(() => window.paintForever.pencil([[10, 10], [50, 50]]))
  await page.getByRole('button', { name: 'Edit colors' }).click()
  await page.keyboard.press('ControlOrMeta+z')
  expect(await page.evaluate(() => window.paintForever.getState().canUndo)).toBe(true)
})

test('a color code can be copied, typed and pasted in any format', async ({ page, context, baseURL }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(baseURL!).origin })
  await page.goto('./')
  await page.waitForFunction(() => 'paintForever' in window)
  const dialog = page.getByRole('dialog', { name: 'Edit colors' })
  const field = dialog.getByRole('textbox', { name: 'Color code' })
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText())
  const fresh = () => dialog.locator('.new').evaluate((el) => getComputedStyle(el).backgroundColor)

  await page.locator('.panel .palette').getByTitle('#ff8000').click()
  await page.getByRole('button', { name: 'Edit colors' }).click()
  await dialog.getByRole('tab', { name: 'Spectrum' }).click()
  await expect(field).toHaveValue('#ff8000')
  for (const [format, code] of [['HEX', '#ff8000'], ['RGB', 'rgb(255, 128, 0)'], ['HSL', 'hsl(30, 100%, 50%)'], ['HSV', 'hsv(30, 100%, 100%)']]) {
    await dialog.getByRole('combobox', { name: 'Color format' }).selectOption(format)
    await expect(field).toHaveValue(code)
    await dialog.getByRole('button', { name: 'Copy' }).or(dialog.getByRole('button', { name: 'Copied' })).click()
    await expect.poll(clipboard).toBe(code)
  }
  await page.screenshot({ path: test.info().outputPath('code.png') })

  // Something else is marked and can't be confirmed.
  await field.fill('not a color')
  await expect(field).toHaveAttribute('aria-invalid', 'true')
  await expect(dialog.getByRole('button', { name: 'OK' })).toBeDisabled()

  // Pasted into the field: any format, whichever is chosen. Enter is OK.
  await page.evaluate(() => navigator.clipboard.writeText('rgb(118, 146, 188)'))
  await field.focus()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('ControlOrMeta+v')
  expect(await fresh()).toBe('rgb(118, 146, 188)')
  await page.keyboard.press('Enter')
  await expect(dialog).toHaveCount(0)
  expect(await color(page, 1)).toBe('rgb(118, 146, 188)')

  // Pasted without a click into the field, from the grid.
  await page.evaluate(() => navigator.clipboard.writeText('#123456'))
  await page.getByRole('button', { name: 'Edit colors' }).click()
  await dialog.getByRole('tab', { name: 'Grid' }).click()
  await page.keyboard.press('ControlOrMeta+v')
  await expect(dialog.getByRole('tab', { name: 'Spectrum' })).toHaveAttribute('aria-selected', 'true')
  expect(await fresh()).toBe('rgb(18, 52, 86)')
  await dialog.getByRole('button', { name: 'OK' }).click()
  expect(await color(page, 1)).toBe('rgb(18, 52, 86)')
})
