import { expect, test, type Page } from '@playwright/test'
import { openCanvas } from './canvas'

// Canvas pointer handling in paint-web's Workspace.tsx (onPointerDown/Move/Up/
// Cancel, onLostPointerCapture) and canvas/pointerFilter.ts, with real input.

test('a mouse stroke draws, ends on release and is one undo step', async ({ page }) => {
  const canvas = await openCanvas(page)
  await canvas.drag(20, 40, 200, 40)
  expect(await canvas.darkNear(100, 40)).toBe(true)
  expect(await canvas.canUndo()).toBe(true)

  // After the release, moving the mouse draws nothing.
  await canvas.move(200, 150)
  expect(await canvas.darkNear(200, 100)).toBe(false)

  await page.evaluate(() => window.paintForever.undo())
  expect(await canvas.darkNear(100, 40)).toBe(false)
  expect(await canvas.canUndo()).toBe(false)
})

test('the right button draws in color 2', async ({ page }) => {
  const canvas = await openCanvas(page)
  // A black canvas, so color 2 (white) shows.
  await page.evaluate(() => window.paintForever.fill(5, 5, { color: '#000000' }))
  expect(await page.evaluate(() => window.paintForever.getState().color2)).toBe('#ffffff')
  await canvas.drag(20, 60, 200, 60, 'right')
  const [r, g, b] = await canvas.pixel(100, 60)
  expect(r + g + b).toBeGreaterThan(3 * 200)
})

test('a stroke released outside the canvas still ends there', async ({ page }) => {
  const canvas = await openCanvas(page)
  await canvas.move(20, 80, 1)
  await page.mouse.down()
  await canvas.move(460, 80) // past the right edge (the image is 400 wide)
  await page.mouse.up()
  expect(await canvas.darkNear(390, 80)).toBe(true)

  // Back over the canvas with no button held: nothing more is drawn.
  await canvas.move(200, 200)
  expect(await canvas.darkNear(300, 140)).toBe(false)
})

test('a stroke that loses pointer capture is committed and kept (a349b2c)', async ({ page }) => {
  const canvas = await openCanvas(page)
  await page.evaluate(() => {
    const el = document.querySelector('.page')!
    el.addEventListener('pointerdown', (e) => ((window as unknown as { lastPointer: number }).lastPointer = (e as PointerEvent).pointerId))
  })
  await canvas.move(20, 100, 1)
  await page.mouse.down()
  await canvas.move(200, 100)
  // The browser drops capture before the button comes up (focus lost, released elsewhere).
  await page.evaluate(() => {
    document.querySelector('.page')!.releasePointerCapture((window as unknown as { lastPointer: number }).lastPointer)
  })
  await page.mouse.up()

  expect(await canvas.darkNear(100, 100)).toBe(true)
  expect(await canvas.canUndo()).toBe(true)
  // The stroke no longer follows the mouse...
  await canvas.move(200, 250)
  expect(await canvas.darkNear(200, 180)).toBe(false)
  // ...and the next click doesn't drop it.
  await canvas.click(300, 250)
  expect(await canvas.darkNear(100, 100)).toBe(true)
  expect(await canvas.darkNear(300, 250)).toBe(true)
})

test('a stroke whose release was missed ends at the next button-less move', async ({ page }) => {
  const canvas = await openCanvas(page)
  await canvas.move(20, 120, 1)
  await page.mouse.down()
  await canvas.move(200, 120)
  // The button came up outside the window: the page only sees a move with no buttons.
  const [x, y] = canvas.at(200, 220)
  await page.evaluate(([cx, cy]) => {
    document.querySelector('.page')!.dispatchEvent(
      new PointerEvent('pointermove', { bubbles: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, buttons: 0, clientX: cx, clientY: cy }),
    )
  }, [x, y])
  expect(await canvas.darkNear(100, 120)).toBe(true)
  expect(await canvas.darkNear(200, 170)).toBe(false)
  await page.mouse.up()

  await canvas.click(300, 250)
  expect(await canvas.darkNear(100, 120)).toBe(true)
})

test.describe('touch', () => {
  test.use({ hasTouch: true })

  test('a second finger during a stroke is ignored', async ({ page }) => {
    const canvas = await openCanvas(page)
    const cdp = await page.context().newCDPSession(page)
    const point = (id: number, x: number, y: number) => {
      const [cx, cy] = canvas.at(x, y)
      return { id, x: cx, y: cy }
    }
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: ReturnType<typeof point>[]) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints })

    // Finger 0 draws along y = 60.
    await touch('touchStart', [point(0, 20, 60)])
    for (let x = 40; x <= 120; x += 20) await touch('touchMove', [point(0, x, 60)])
    // Finger 1 lands and moves along y = 200 while finger 0 keeps drawing.
    await touch('touchStart', [point(0, 120, 60), point(1, 20, 200)])
    for (let x = 40; x <= 200; x += 20) await touch('touchMove', [point(0, 120 + x / 2, 60), point(1, x, 200)])
    await touch('touchEnd', [])

    expect(await canvas.darkNear(60, 60)).toBe(true)
    expect(await canvas.darkNear(200, 60)).toBe(true)
    expect(await canvas.darkNear(100, 200)).toBe(false)
    expect(await canvas.canUndo()).toBe(true)
  })

  /** Fingers at client positions, through real touch input. */
  async function fingers(page: Page) {
    const cdp = await page.context().newCDPSession(page)
    return (type: 'touchStart' | 'touchMove' | 'touchEnd', points: [number, number][]) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ id, x, y })) })
  }
  const zoom = (page: Page) => page.getByRole('slider', { name: 'Zoom' }).inputValue()

  test('two fingers zoom and draw nothing', async ({ page }) => {
    const canvas = await openCanvas(page, 1200, 900)
    const undoBefore = await canvas.canUndo()
    const touch = await fingers(page)
    const before = await zoom(page)
    const [x, y] = canvas.at(150, 120)
    // The second finger lands a moment after the first, as on a real screen.
    await touch('touchStart', [[x - 30, y]])
    await touch('touchStart', [[x - 30, y], [x + 30, y]])
    for (let d = 35; d <= 70; d += 5) await touch('touchMove', [[x - d, y], [x + d, y]])
    await expect.poll(() => zoom(page)).toBe(String(Number(before) + 1))
    // The image point between the fingers stays between them.
    const box = (await page.locator('.page').boundingBox())!
    expect(Math.abs(box.x + 150.5 * 2 - x)).toBeLessThanOrEqual(2)
    expect(Math.abs(box.y + 120.5 * 2 - y)).toBeLessThanOrEqual(2)
    // The finger left over doesn't draw either.
    await touch('touchEnd', [[x + 70, y]])
    await touch('touchMove', [[x + 20, y + 40]])
    await touch('touchEnd', [])
    expect(await canvas.canUndo()).toBe(undoBefore)
    expect(await canvas.darkNear(120, 120)).toBe(false)
    expect(await canvas.darkNear(180, 120)).toBe(false)
  })

  test('two fingers beside the canvas zoom out', async ({ page }) => {
    const canvas = await openCanvas(page)
    const touch = await fingers(page)
    const before = await zoom(page)
    const [x, y] = canvas.at(500, 350)
    await touch('touchStart', [[x - 80, y], [x + 80, y]])
    for (let d = 75; d >= 35; d -= 5) await touch('touchMove', [[x - d, y], [x + d, y]])
    await touch('touchEnd', [])
    await expect.poll(() => zoom(page)).toBe(String(Number(before) - 1))
  })

  test('a tap draws a dot and one finger draws a stroke', async ({ page }) => {
    const canvas = await openCanvas(page)
    const touch = await fingers(page)
    await touch('touchStart', [canvas.at(50, 50)])
    await touch('touchEnd', [])
    await expect.poll(() => canvas.darkNear(50, 50)).toBe(true)
    await touch('touchStart', [canvas.at(100, 100)])
    for (let x = 110; x <= 200; x += 10) await touch('touchMove', [canvas.at(x, 100)])
    await touch('touchEnd', [])
    await expect.poll(() => canvas.darkNear(150, 100)).toBe(true)
    expect(await canvas.darkNear(100, 100)).toBe(true) // from where the finger landed
  })

  test('a pinch over a dragged selection keeps its pixels', async ({ page }) => {
    const canvas = await openCanvas(page)
    await page.evaluate(() => window.paintForever.shape('rectangle', 60, 60, 60, 60, { fill: '#000000' }))
    await page.keyboard.press('ControlOrMeta+a')
    await expect(page.locator('.overlay .frame')).toHaveCount(1)
    const touch = await fingers(page)
    const a = canvas.at(90, 90)
    const b = canvas.at(200, 90)
    await touch('touchStart', [a])
    await page.waitForTimeout(120) // long enough for the drag to begin
    await touch('touchMove', [[a[0] + 8, a[1]]])
    await touch('touchStart', [[a[0] + 8, a[1]], b])
    await touch('touchMove', [[a[0] + 12, a[1]], [b[0] + 4, b[1]]])
    await touch('touchEnd', [])
    await page.getByRole('button', { name: 'Pencil', exact: true }).click() // commits the selection
    await expect.poll(() => canvas.darkNear(90, 90)).toBe(true)
    expect(await canvas.darkNear(56, 90)).toBe(false)
    expect(await canvas.darkNear(64, 90)).toBe(true) // back where it was
    expect(await canvas.darkNear(126, 90)).toBe(false)
  })
})
