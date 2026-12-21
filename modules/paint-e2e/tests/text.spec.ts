import { expect, test } from '@playwright/test'
import { openCanvas } from './canvas'

// The text tool's box (paint-web MainWindow.tsx, Workspace.tsx TextEditor, ui.ts fitTextBox).

test('the text box grows as its text wraps, and every line is stamped', async ({ page }) => {
  const canvas = await openCanvas(page)
  await page.getByRole('button', { name: 'Text', exact: true }).click()
  // A click makes a one-line box (120 x 30) at (20, 20).
  await canvas.click(20, 20)
  const editor = page.locator('.text-editor')
  await expect(editor).toBeVisible()
  const before = (await editor.boundingBox())!.height
  await page.keyboard.type('Hello from the text tool, wrapped over lines')
  await expect.poll(async () => (await editor.boundingBox())!.height).toBeGreaterThan(before * 2)

  // Commit with a click outside the box.
  await canvas.click(300, 250)
  await expect(editor).toBeHidden()

  // Ink on the first line and well below the original 30 px box.
  const inkRows = await page.evaluate(() => {
    const rows: number[] = []
    for (let y = 20; y < 140; y++)
      for (let x = 20; x < 140; x++) {
        const [r, g, b] = window.paintForever.getPixel(x, y)
        if (r + g + b < 3 * 128) {
          rows.push(y)
          break
        }
      }
    return rows
  })
  expect(Math.min(...inkRows)).toBeLessThan(40)
  expect(Math.max(...inkRows)).toBeGreaterThan(70)
})
