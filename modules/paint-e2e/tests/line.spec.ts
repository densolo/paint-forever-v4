import { expect, test } from '@playwright/test'
import { openCanvas } from './canvas'

// The line's grips with real input (paint-wasm `shapes/line.rs`, Workspace.tsx overlay).

test('an editable line can be adjusted by its end grip and moved whole', async ({ page }) => {
  const canvas = await openCanvas(page)
  await page.getByRole('button', { name: 'Line', exact: true }).click()
  await canvas.drag(40, 50, 240, 50)
  await expect(page.locator('.overlay .grip')).toHaveCount(2)

  // Drag the right end down.
  await canvas.drag(240, 50, 240, 150)
  // Drag the whole line by its middle.
  await canvas.drag(140, 100, 140, 160)
  // Commit with a press away from it.
  await canvas.click(350, 280)
  await expect(page.locator('.overlay .grip')).toHaveCount(0)

  // The line now runs from (40, 110) to (240, 210); its old place is empty.
  expect(await canvas.darkNear(140, 160)).toBe(true)
  expect(await canvas.darkNear(140, 50)).toBe(false)
  expect(await canvas.darkNear(200, 50)).toBe(false)
  expect(await canvas.canUndo()).toBe(true)
})
