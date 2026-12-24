import { expect, test, type Page } from '@playwright/test'

// File > Restore closed picture: thumbnails of closed tabs' pictures.

async function openApp(page: Page): Promise<void> {
  await page.goto('./')
  await ready(page)
}

const ready = (page: Page) => page.waitForFunction(() => 'paintForever' in window)

/** Draws a red picture of the given width in its own tab, waits until it is saved, and closes the tab. */
async function closedTab(page: Page, width: number): Promise<void> {
  const tab = await page.context().newPage()
  await openApp(tab)
  await tab.evaluate((w) => {
    window.paintForever.newImage(w, 60)
    window.paintForever.fill(5, 5, { color: '#ff0000' })
  }, width)
  await expect.poll(() => tab.evaluate(savedWidths)).toContain(width)
  await tab.close()
}

async function savedWidths(): Promise<number[]> {
  const name = location.pathname.includes('/staging/') ? 'paint-forever-staging' : 'paint-forever'
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  const all = await new Promise<{ width: number }[]>((resolve) => {
    const request = db.transaction('manifests').objectStore('manifests').getAll()
    request.onsuccess = () => resolve(request.result)
  })
  db.close()
  return all.map((m) => m.width)
}

async function openDialog(page: Page) {
  await page.getByRole('button', { name: 'File', exact: true }).click()
  await page.getByRole('menuitem', { name: /^Restore closed picture/ }).click()
  return page.getByRole('dialog', { name: 'Restore closed picture' })
}

const state = (page: Page) =>
  page.evaluate(() => ({ width: window.paintForever.getState().width, pixel: window.paintForever.getPixel(5, 5), canUndo: window.paintForever.getState().canUndo }))

test('a closed picture comes back in an untouched tab, undo included, and stays after a reload', async ({ page }) => {
  await openApp(page)
  await closedTab(page, 123)
  const dialog = await openDialog(page)
  await dialog.getByRole('button', { name: /123 × 60/ }).click()

  const restored = { width: 123, pixel: [255, 0, 0, 255], canUndo: true }
  await expect.poll(() => state(page).catch(() => null)).toEqual(restored)
  expect(new URL(page.url()).hash).toBe('')
  await page.reload()
  await ready(page)
  expect(await state(page)).toEqual(restored)
})

test('with a drawing in this tab, it opens in a new one', async ({ page }) => {
  await openApp(page)
  await page.evaluate(() => window.paintForever.fill(5, 5, { color: '#0000ff' }))
  await closedTab(page, 124)
  const dialog = await openDialog(page)
  const [tab] = await Promise.all([page.context().waitForEvent('page'), dialog.getByRole('button', { name: /124 × 60/ }).click()])
  await ready(tab)
  expect((await state(tab)).width).toBe(124)
  expect((await state(page)).pixel).toEqual([0, 0, 255, 255])

  // Open again, so no longer on the list.
  await expect((await openDialog(page)).getByText('No closed pictures.')).toBeVisible()
})

test('closed pictures can be deleted, one or all', async ({ page }) => {
  test.slow() // four tabs, each waiting for its autosave
  await openApp(page)
  for (const width of [125, 126, 127]) await closedTab(page, width)
  const dialog = await openDialog(page)
  const pictures = dialog.getByRole('listitem')
  await expect(pictures).toHaveCount(3)
  // The latest first.
  await expect(pictures.first()).toContainText('127 × 60')

  page.once('dialog', (d) => void d.dismiss())
  await pictures.first().getByRole('button', { name: 'Delete Untitled' }).click()
  await expect(pictures).toHaveCount(3)

  page.on('dialog', (d) => void d.accept())
  await pictures.first().getByRole('button', { name: 'Delete Untitled' }).click()
  await expect(pictures).toHaveCount(2)
  await dialog.getByRole('button', { name: 'Delete all' }).click()
  await expect(dialog.getByText('No closed pictures.')).toBeVisible()
  await expect.poll(() => page.evaluate(savedWidths)).not.toContain(125)
})
