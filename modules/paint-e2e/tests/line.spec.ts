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

test('an editable line shows resize arrows at its ends and the move arrow on the line', async ({ page }) => {
  const canvas = await openCanvas(page)
  await page.getByRole('button', { name: 'Line', exact: true }).click()
  const cursorAt = (x: number, y: number) => page.evaluate(([cx, cy]) => getComputedStyle(document.elementFromPoint(cx, cy)!).cursor, canvas.at(x, y))
  const held = () => page.locator('.page').evaluate((p) => getComputedStyle(p).cursor)

  await canvas.drag(40, 50, 240, 50)
  await expect(page.locator('.overlay .grip')).toHaveCount(2)
  expect(await cursorAt(40, 50)).toBe('ew-resize')
  expect(await cursorAt(240, 50)).toBe('ew-resize')
  expect(await cursorAt(140, 50)).toBe('move')
  expect(await cursorAt(140, 90)).toBe('crosshair')

  // Turned to a diagonal; the pointer stays while the end is dragged.
  await canvas.move(240, 50, 1)
  await page.mouse.down()
  await canvas.move(240, 250)
  await expect.poll(held).toBe('ew-resize')
  await page.mouse.up()
  await expect.poll(held).toBe('crosshair')
  await expect.poll(() => cursorAt(240, 250)).toBe('nwse-resize')
  // On the line, and in the empty corner of its bounding box.
  expect(await cursorAt(140, 150)).toBe('move')
  expect(await cursorAt(220, 70)).toBe('crosshair')
})
