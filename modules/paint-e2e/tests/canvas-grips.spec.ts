import { expect, test, type Page } from '@playwright/test'
import { openCanvas } from './canvas'

/** Pastes a red picture as wide as the canvas and higher, which grows the canvas to 400 x 350 and fills it. */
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

test('a canvas grip resizes the canvas', async ({ page }) => {
  await openCanvas(page)
  await dragCorner(page)
  await page.mouse.up()
  await expect.poll(() => canvasSize(page)).toBe('300x250')
  await expect(page.locator('.grip-outline')).toHaveCount(0)
})

// Both had grips in the same places, and the canvas's won: the picture was cropped.
for (const [name, x, y, pixels] of [
  ['corner', 400, 350, { red: [295, 295], white: [305, 305] }],
  ['right', 400, 175, { red: [295, 345], white: [305, 345] }],
  ['bottom', 200, 350, { red: [395, 295], white: [395, 305] }],
] as const) {
  test(`a pasted picture that fills the canvas scales by its ${name} grip`, async ({ page }) => {
    const canvas = await openCanvas(page)
    await pasteBigPicture(page)
    await expect(page.locator('.canvas-grip')).toHaveCount(0)
    // The grip is drawn just outside the canvas.
    const [gx, gy] = [x === 400 ? x + 3 : x, y === 350 ? y + 3 : y]
    await canvas.drag(gx, gy, gx - 100, gy - 50)
    expect(await canvasSize(page)).toBe('400x350')

    // A click on the gray area places it; the canvas grips are back.
    await canvas.click(440, 380)
    await expect(page.locator('.overlay .frame')).toHaveCount(0)
    await expect(page.locator('.canvas-grip')).toHaveCount(3)
    expect(await canvas.pixel(...(pixels.red as [number, number]))).toEqual([255, 0, 0, 255])
    expect(await canvas.pixel(...(pixels.white as [number, number]))).toEqual([255, 255, 255, 255])
  })
}

// The button's release can go elsewhere: to another window, or to the
// system's screenshot tool. The frame once stayed, and nothing was resized.
test('a canvas grip that loses the pointer still resizes the canvas', async ({ page }) => {
  await openCanvas(page)
  await page.evaluate(() => window.addEventListener('pointerdown', (e) => ((window as unknown as { id: number }).id = e.pointerId), { capture: true, once: true }))
  await dragCorner(page)
  await page.locator('.canvas-grip.corner').evaluate((grip) => grip.releasePointerCapture((window as unknown as { id: number }).id))
  await page.mouse.move(5, 5) // the browser reports the loss with the next event
  await expect.poll(() => canvasSize(page)).toBe('300x250')
  await expect(page.locator('.grip-outline')).toHaveCount(0)
})

test('a canvas grip whose release was missed stops following the mouse', async ({ page }) => {
  await openCanvas(page)
  await dragCorner(page)
  // The mouse comes back with no button held.
  await page.locator('.canvas-grip.corner').evaluate((grip) => grip.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, pointerType: 'mouse', buttons: 0, clientX: 5, clientY: 5, bubbles: true })))
  await expect.poll(() => canvasSize(page)).toBe('300x250')
  await expect(page.locator('.grip-outline')).toHaveCount(0)
})
