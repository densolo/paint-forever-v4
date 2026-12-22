import { expect, test } from '@playwright/test'
import { openCanvas } from './canvas'

// The View tab's checkboxes (paint-web components/viewOptions.ts).
test('rulers, gridlines and the status bar stay as they were after a reload', async ({ page }) => {
  await openCanvas(page)
  await page.getByRole('tab', { name: 'View' }).click()
  await page.getByLabel('Rulers').check()
  await page.getByLabel('Gridlines').check()
  await page.getByLabel('Status bar').uncheck()

  await page.reload()
  await page.waitForFunction(() => 'paintForever' in window)
  await expect(page.locator('.gridlines')).toBeVisible()
  await page.getByRole('tab', { name: 'View' }).click()
  await expect(page.getByLabel('Rulers')).toBeChecked()
  await expect(page.getByLabel('Gridlines')).toBeChecked()
  await expect(page.getByLabel('Status bar')).not.toBeChecked()
})
