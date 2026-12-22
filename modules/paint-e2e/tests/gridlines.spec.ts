import { expect, test } from '@playwright/test'
import { openCanvas } from './canvas'

// View > Gridlines (paint-web Workspace.tsx, gridStep in canvas/zoom.ts).
test('gridlines show at every zoom, 10 pixels apart at 100 % and one pixel from 400 %', async ({ page }) => {
  await openCanvas(page)
  await page.evaluate(() => window.paintForever.shape('oval', 40, 40, 160, 100, { fill: '#7692bc', outline: '#000000', size: 3 }))
  await page.getByRole('tab', { name: 'View' }).click()
  await expect(page.locator('.gridlines')).toHaveCount(0)
  await page.getByLabel('Gridlines').check()
  const zoom = page.getByRole('slider', { name: 'Zoom' })
  for (const [level, points] of [[0, 12.5], [3, 10], [4, 20], [6, 4], [10, 8]] as const) {
    await zoom.fill(String(level))
    await expect(page.locator('#grid')).toHaveAttribute('width', String(points))
    await expect(page.locator('.gridlines')).toBeVisible()
    await page.screenshot({ path: test.info().outputPath(`grid-${level}.png`) })
  }
  // Only a guide on screen: the picture has none of it.
  expect(await page.evaluate(() => window.paintForever.getPixel(9, 9))).toEqual([255, 255, 255, 255])
})
