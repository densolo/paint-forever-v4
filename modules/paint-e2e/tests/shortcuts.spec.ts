import { expect, test } from '@playwright/test'
import { openCanvas } from './canvas'

const isMac = process.platform === 'darwin'

test("only the system's own shortcut key works, and N, W and R stay the browser's", async ({ page }) => {
  const canvas = await openCanvas(page)
  await canvas.click(50, 50)
  const other = isMac ? 'Control' : 'Meta'
  await page.keyboard.press(`${other}+z`)
  expect(await canvas.canUndo()).toBe(true)

  // Sent to the page only: real presses would close or reload the tab.
  const taken = await page.evaluate((mac) => {
    const press = (key: string) =>
      !window.dispatchEvent(new KeyboardEvent('keydown', { key, metaKey: mac, ctrlKey: !mac, cancelable: true }))
    return { n: press('n'), w: press('w'), r: press('r'), g: press('g') }
  }, isMac)
  expect(taken).toEqual({ n: false, w: false, r: false, g: true })

  await page.keyboard.press('ControlOrMeta+z')
  expect(await canvas.canUndo()).toBe(false)
})

test('the help page names the key of this system', async ({ page }) => {
  await page.goto('./help.html')
  await expect(page.locator('kbd.mod').first()).toHaveText(isMac ? 'Cmd' : 'Ctrl')
})
