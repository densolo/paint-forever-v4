import { describe, expect, it } from 'vitest'
import { DesktopHost, type DesktopMessage } from './desktopHost'

function make(info = { platform: 'mac' as const, windowId: 'window-a', keep: ['window-b'] }) {
  const sent: DesktopMessage[] = []
  return { host: new DesktopHost(info, (m) => sent.push(m)), sent }
}

describe('DesktopHost', () => {
  it("shows the window's picture and keeps the other windows' pictures", async () => {
    const { host } = make()
    expect((await host.resolveIdentity()).tabId).toBe('window-a')
    expect(host.keptPictures).toEqual(['window-b'])
    expect(host.hasMenuBar).toBe(true)
  })

  // Copying encodes a PNG, which needs a real canvas: the Mac app's
  // WebAppLoadTests cover it end to end.
  it('leaves reading the clipboard to the app', async () => {
    const { host, sent } = make()
    expect(await host.readClipboardImage()).toBeNull()
    expect(sent).toEqual([{ type: 'paste' }])
  })

  it('reports the undo state for the menus', () => {
    const { host, sent } = make()
    host.reportState({ canUndo: true, canRedo: false, hasSelection: true })
    expect(sent).toEqual([{ type: 'state', canUndo: true, canRedo: false, hasSelection: true }])
  })

  it('owns ⌘N and ⌘W, not Ctrl+N or other keys', () => {
    const { host } = make()
    const key = (key: string, mods: Partial<KeyboardEvent> = {}) => ({ key, metaKey: false, ctrlKey: false, ...mods }) as KeyboardEvent
    expect(host.ownsShortcut(key('n', { metaKey: true }))).toBe(true)
    expect(host.ownsShortcut(key('W', { metaKey: true }))).toBe(true)
    expect(host.ownsShortcut(key('n', { ctrlKey: true }))).toBe(false)
    expect(host.ownsShortcut(key('s', { metaKey: true }))).toBe(false)
  })

  it('registers the menu command runner and removes it again', () => {
    const { host } = make()
    const run = async () => null
    const stop = host.onMenuCommand(run)
    expect(window.paintDesktopRun).toBe(run)
    stop()
    expect(window.paintDesktopRun).toBeUndefined()
  })
})
