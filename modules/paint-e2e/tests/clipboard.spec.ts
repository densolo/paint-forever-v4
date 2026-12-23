import { expect, test } from '@playwright/test'
import { openCanvas } from './canvas'

// Safari refuses a clipboard write that starts after the click was handled
// (NotAllowedError on an iPad). Chrome allows it, so this checks the timing.
for (const command of ['Copy', 'Cut']) {
  test(`${command} writes to the clipboard while the click is being handled`, async ({ page }) => {
    const canvas = await openCanvas(page)
    await canvas.click(50, 50)
    await page.evaluate(() => {
      const w = window as unknown as { inClick: boolean; copied: { inClick: boolean; type: string; size: number } | null }
      w.inClick = false
      w.copied = null
      window.addEventListener('click', () => (w.inClick = true), { capture: true })
      window.addEventListener('click', () => (w.inClick = false))
      navigator.clipboard.write = async ([item]) => {
        const inClick = w.inClick
        const blob = await item.getType('image/png')
        w.copied = { inClick, type: blob.type, size: blob.size }
      }
    })
    await page.keyboard.press('ControlOrMeta+a')
    await page.locator('.panel').getByRole('button', { name: command, exact: true }).click()
    await expect.poll(() => page.evaluate(() => (window as unknown as { copied: unknown }).copied)).toMatchObject({ inClick: true, type: 'image/png' })
    // Cut also clears the selection, once the copy succeeded.
    await expect.poll(() => canvas.darkNear(50, 50)).toBe(command === 'Copy')
  })
}
