# Settings dialog

## Prompt
Help and About don't belong in the web app's File menu. Drop Help (the ? button at the right already opens it) and, as in Windows 11's Paint, add a settings icon next to it that shows About and settings. For the saved pictures, show what is kept and a hint on how to delete it that suits most browsers, without a button.

## Approach
- `File` keeps New, New tab, Open, Save, Save as.
- `.tab-tools` at the right end of the tab row holds ? and a gear. Both are hidden where the platform has a menu bar (the Mac app).
- The gear opens a menu (the user's choice after trying one combined dialog): Settings and About Paint Forever.
- `SettingsDialog`: "Saved pictures" (where they are, the 7 days, how to delete the site's data). `AboutDialog`: what it had (version, source, feedback through GitHub issues, privacy, license). Dialogs, not a page as in Windows: there is little to set.

## Later
- A theme setting (Light, Dark, system).
- A button that deletes the pictures of closed tabs. The app can tell which of its tabs are open (Web Locks, used by the 7-day cleanup), so it needs no permission.

## Testing
Playwright (`menus.spec.ts`), the Mac app's `WebAppLoadTests` (neither button there), and a look at desktop, tablet and phone widths.
