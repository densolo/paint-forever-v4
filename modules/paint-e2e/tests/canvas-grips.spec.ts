import { expect, test, type Page } from '@playwright/test'
import { openCanvas } from './canvas'

/** Pastes a red picture as wide as the canvas and higher, which grows the canvas to 400 x 350. */
async function pasteBigPicture(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const c = new OffscreenCanvas(400, 350)
    const g = c.getContext('2d')!
    g.fillStyle = 'red'
    g.fillRect(0, 0, 400, 350)
    const data = new DataTransfer()
    data.items.add(new File([await c.convertToBlob()], 'a.png', { type: 'image/png' }))
    document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
  })
  await expect(page.locator('.overlay .frame')).toBeVisible()
  await expect.poll(() => canvasSize(page)).toBe('400x350')
}

const canvasSize = (page: Page) => page.locator('.page canvas').first().evaluate((c: HTMLCanvasElement) => `${c.width}x${c.height}`)

/** Presses the corner grip and drags it 100 left and 50 up, the button still down. */
async function dragCorner(page: Page): Promise<void> {
  const box = (await page.locator('.canvas-grip.corner').boundingBox())!
  const [x, y] = [box.x, box.y]
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - 100, y - 50, { steps: 5 })
  await expect(page.locator('.grip-outline')).toBeVisible()
}

test('a canvas grip resizes the canvas under a pasted picture', async ({ page }) => {
  const canvas = await openCanvas(page)
  await pasteBigPicture(page)
  await dragCorner(page)
  await page.mouse.up()
  await expect.poll(() => canvasSize(page)).toBe('300x300')
  await expect(page.locator('.grip-outline')).toHaveCount(0)
  expect(await canvas.pixel(299, 299)).toEqual([255, 0, 0, 255])
})

// The button's release can go elsewhere: to another window, or to the
// system's screenshot tool. The frame once stayed, and nothing was resized.
test('a canvas grip that loses the pointer still resizes the canvas', async ({ page }) => {
  await openCanvas(page)
  await pasteBigPicture(page)
  await page.evaluate(() => window.addEventListener('pointerdown', (e) => ((window as unknown as { id: number }).id = e.pointerId), { capture: true, once: true }))
  await dragCorner(page)
  await page.locator('.canvas-grip.corner').evaluate((grip) => grip.releasePointerCapture((window as unknown as { id: number }).id))
  await page.mouse.move(5, 5) // the browser reports the loss with the next event
  await expect.poll(() => canvasSize(page)).toBe('300x300')
  await expect(page.locator('.grip-outline')).toHaveCount(0)
})

test('a canvas grip whose release was missed stops following the mouse', async ({ page }) => {
  await openCanvas(page)
  await pasteBigPicture(page)
  await dragCorner(page)
  // The mouse comes back with no button held.
  await page.locator('.canvas-grip.corner').evaluate((grip) => grip.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, pointerType: 'mouse', buttons: 0, clientX: 5, clientY: 5, bubbles: true })))
  await expect.poll(() => canvasSize(page)).toBe('300x300')
  await expect(page.locator('.grip-outline')).toHaveCount(0)
})
