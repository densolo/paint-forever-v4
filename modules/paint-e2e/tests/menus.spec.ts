import { expect, test } from '@playwright/test'

// The web version's own menus. The Mac app hides the File menu and the Help
// link (its menu bar has them); its tests check that they're gone
// (modules/paint-mac-desktop: WebAppLoadTests, LaunchTests).

test('the File menu has New, Open, Save, Help and About', async ({ page }) => {
  await page.goto('./')
  await page.waitForFunction(() => 'paintForever' in window)
  expect(await page.evaluate(() => 'paintDesktop' in window)).toBe(false)

  await page.getByRole('button', { name: 'File', exact: true }).click()
  for (const item of ['New', 'Open…', 'Save as PNG', 'Help', 'About Paint Forever']) {
    await expect(page.getByRole('menuitem', { name: new RegExp(`^${item}`) })).toBeVisible()
  }
  await page.getByRole('menuitem', { name: /^About Paint Forever/ }).click()
  await expect(page.getByRole('dialog')).toContainText('Version')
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
