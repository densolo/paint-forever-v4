import { expect, test } from '@playwright/test'

// The web version's own menus. The Mac app hides the File menu, the Help
// link and Settings (its menu bar has them); its tests check that they're gone
// (modules/paint-mac-desktop: WebAppLoadTests, LaunchTests).

test('the File menu has New, New tab, Open, Restore, Save, Save as', async ({ page }) => {
  await page.goto('./')
  await page.waitForFunction(() => 'paintForever' in window)
  expect(await page.evaluate(() => 'paintDesktop' in window)).toBe(false)

  await page.getByRole('button', { name: 'File', exact: true }).click()
  for (const item of [/^New(?! tab)/, /^New tab/, /^Open…/, /^Restore closed picture…/, /^Save(?! as)/, /^Save as…/]) {
    await expect(page.getByRole('menuitem', { name: item })).toBeVisible()
  }
  // Help and About are at the right end of the tab row instead.
  await expect(page.getByRole('menuitem')).toHaveCount(6)
})

test('the gear has Settings, about saved pictures, and About', async ({ page }) => {
  await page.goto('./')
  const gear = page.getByRole('button', { name: 'Settings and About' })
  await gear.click()
  await page.getByRole('menuitem', { name: 'Settings', exact: true }).click()
  const settings = page.getByRole('dialog', { name: 'Settings' })
  await expect(settings).toContainText(new URL(page.url()).hostname)
  await page.keyboard.press('Escape')
  await expect(settings).toHaveCount(0)

  await gear.click()
  await page.getByRole('menuitem', { name: 'About Paint Forever' }).click()
  const about = page.getByRole('dialog', { name: 'Paint Forever' })
  await expect(about).toContainText('Version')
  await expect(about.getByRole('link', { name: 'Send feedback' })).toHaveAttribute('href', /\/issues\/new$/)
})

test('the Help link opens the help page', async ({ page }) => {
  await page.goto('./')
  const help = page.getByRole('link', { name: 'Help' })
  await expect(help).toBeVisible()
  const [popup] = await Promise.all([page.waitForEvent('popup'), help.click()])
  await expect(popup).toHaveURL(/\/help(\.html)?$/)
})

test('shortcut labels follow the keyboard: ⌘ on Apple, Ctrl elsewhere', async ({ page }) => {
  await page.goto('./')
  const apple = await page.evaluate(() => /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent))
  await expect(page.locator('button[title^="Save"]').first()).toHaveAttribute('title', apple ? 'Save (⌘S)' : 'Save (Ctrl+S)')
  await expect(page.locator('button[title^="Redo"]').first()).toHaveAttribute('title', apple ? 'Redo (⇧⌘Z)' : 'Redo (Ctrl+Y)')
})

test('Save as… downloads under the chosen name and type; Save reuses it', async ({ page }) => {
  await page.goto('./')
  await page.waitForFunction(() => 'paintForever' in window)
  await page.evaluate(() => window.paintForever.newImage(60, 40))

  // The first Save asks for a name, like Save as….
  await page.getByRole('button', { name: 'File', exact: true }).click()
  await page.getByRole('menuitem', { name: /^Save(?! as)/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Save as' })
  await dialog.getByRole('textbox').fill('holiday')
  await dialog.getByRole('combobox').selectOption('jpeg')
  await expect(dialog).toContainText('transparent areas are saved as white')
  const [jpeg] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download' }).click()])
  expect(jpeg.suggestedFilename()).toBe('holiday.jpg')
  await expect(page).toHaveTitle('holiday.jpg - Paint')

  // Save again: no dialog, the same name.
  const [again] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^Save \(/ }).click()])
  expect(again.suggestedFilename()).toBe('holiday.jpg')
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // A name typed with an extension picks that type.
  await page.getByRole('button', { name: 'File', exact: true }).click()
  await page.getByRole('menuitem', { name: /^Save as…/ }).click()
  await dialog.getByRole('textbox').fill('sketch.png')
  const [png] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download' }).click()])
  expect(png.suggestedFilename()).toBe('sketch.png')
})

test('New tab opens a blank picture in a new tab', async ({ page }) => {
  await page.goto('./')
  await page.waitForFunction(() => 'paintForever' in window)
  await page.evaluate(() => window.paintForever.newImage(50, 50))
  await page.getByRole('button', { name: 'File', exact: true }).click()
  const [tab] = await Promise.all([page.context().waitForEvent('page'), page.getByRole('menuitem', { name: /^New tab/ }).click()])
  await tab.waitForFunction(() => 'paintForever' in window)
  expect(await tab.evaluate(() => window.paintForever.getState().width)).not.toBe(50)
})
