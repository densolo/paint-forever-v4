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

// Pasted at the picture's own corner, the image would be out of view here, as
// if Paste had done nothing.
for (const how of ['button', 'keyboard']) {
  test(`Paste (${how}) puts the image where the zoomed-in view shows it`, async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    const canvas = await openCanvas(page, 800, 600)
    // Cut a small dot, so that the clipboard holds a real image.
    await canvas.click(300, 300)
    await page.getByTitle('Select', { exact: true }).first().click()
    await page.getByRole('menuitem', { name: 'Rectangular selection' }).or(page.getByText('Rectangular selection', { exact: true })).first().click()
    await canvas.drag(280, 280, 320, 320)
    await page.keyboard.press('ControlOrMeta+x')
    await expect.poll(() => canvas.darkNear(300, 300)).toBe(false)

    for (let i = 0; i < 4; i++) await page.keyboard.press('ControlOrMeta+=')
    const scroller = page.locator('.scroller')
    await expect.poll(() => scroller.evaluate((s) => ((s.scrollLeft = 1500), (s.scrollTop = 1000), s.scrollLeft + s.scrollTop))).toBe(2500)
    if (how === 'button') await page.locator('.panel').getByRole('button', { name: 'Paste', exact: true }).click()
    else await page.keyboard.press('ControlOrMeta+v')

    const frame = page.locator('.page svg rect').first()
    await expect(frame).toBeVisible()
    const [f, view] = [(await frame.boundingBox())!, (await scroller.boundingBox())!]
    expect(Math.abs(f.x - view.x)).toBeLessThan(12)
    expect(Math.abs(f.y - view.y)).toBeLessThan(12)
  })
}
