import { describe, expect, it } from 'vitest'
import { DesktopPlatform, type DesktopMessage } from '../desktopPlatform'

function make(info = { os: 'mac' as const, windowId: 'window-a', keep: ['window-b'] }) {
  const sent: DesktopMessage[] = []
  return { platform: new DesktopPlatform(info, (m) => sent.push(m)), sent }
}

describe('DesktopPlatform', () => {
  it("shows the window's picture and keeps the other windows' pictures", async () => {
    const { platform } = make()
    expect((await platform.resolveIdentity()).tabId).toBe('window-a')
    expect(platform.keptPictures).toEqual(['window-b'])
    expect(platform.hasMenuBar).toBe(true)
  })

  // Copying encodes a PNG, which needs a real canvas: the Mac app's
  // WebAppLoadTests cover it end to end.
  it('leaves reading the clipboard to the app', async () => {
    const { platform, sent } = make()
    expect(await platform.readClipboardImage()).toBeNull()
    expect(sent).toEqual([{ type: 'paste' }])
  })

  it('reports the undo state for the menus', () => {
    const { platform, sent } = make()
    platform.reportState({ canUndo: true, canRedo: false, hasSelection: true })
    expect(sent).toEqual([{ type: 'state', canUndo: true, canRedo: false, hasSelection: true }])
  })

  it('owns ⌘N, ⌘W and ⌘S, not Ctrl+N or other keys', () => {
    const { platform } = make()
    const key = (key: string, mods: Partial<KeyboardEvent> = {}) => ({ key, metaKey: false, ctrlKey: false, ...mods }) as KeyboardEvent
    expect(platform.ownsShortcut(key('n', { metaKey: true }))).toBe(true)
    expect(platform.ownsShortcut(key('W', { metaKey: true }))).toBe(true)
    expect(platform.ownsShortcut(key('n', { ctrlKey: true }))).toBe(false)
    expect(platform.ownsShortcut(key('s', { metaKey: true }))).toBe(true)
    expect(platform.ownsShortcut(key('s', { ctrlKey: true }))).toBe(false)
  })

  it('leaves opening and saving to the app and tells it which file the picture is', () => {
    const { platform, sent } = make()
    expect(platform.nativeFiles).toBe(true)
    platform.requestOpen()
    platform.requestSave(true)
    platform.fileOpened('photo.jpg')
    platform.fileOpened(null)
    platform.openPicture('closed-id')
    expect(sent).toEqual([
      { type: 'open' },
      { type: 'save', saveAs: true },
      { type: 'file', name: 'photo.jpg' },
      { type: 'file', name: null },
      { type: 'openPicture', id: 'closed-id' },
    ])
  })

  it('registers the menu command runner and removes it again', () => {
    const { platform } = make()
    const run = async () => null
    const stop = platform.onMenuCommand(run)
    expect(window.paintDesktopRun).toBe(run)
    stop()
    expect(window.paintDesktopRun).toBeUndefined()
  })
})
