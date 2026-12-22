import { expect, test } from '@playwright/test'
import { openCanvas } from './canvas'

// The ribbon folds groups in narrow windows, so nothing is cut off.
for (const width of [744, 768, 820, 834, 920, 921, 1024, 1140, 1141, 1280]) {
  test(`the whole Home tab fits a window ${width} px wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await openCanvas(page)
    const box = await page.locator('.edit-colors').boundingBox()
    expect(box!.x + box!.width).toBeLessThanOrEqual(width)
  })
}

test('folded groups keep their commands', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1100 })
  await openCanvas(page)
  await expect(page.getByRole('button', { name: 'Crop' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Image' }).click()
  await page.getByRole('button', { name: 'Select', exact: false }).click()
  await page.getByRole('menuitem', { name: 'Select all' }).click()
  await expect(page.locator('.overlay .frame')).toHaveCount(1)
})
