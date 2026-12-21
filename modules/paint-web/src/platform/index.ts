import { BrowserPlatform } from './browserPlatform'
import { DesktopPlatform } from './desktopPlatform'
import type { Platform } from './platform'

export type { Platform, PlatformState, MenuCommandResult, MenuCommandRunner } from './platform'

/** What this page runs in: the desktop app when it injected `window.paintDesktop`, a browser tab otherwise. */
export const platform: Platform =
  typeof window !== 'undefined' && window.paintDesktop ? new DesktopPlatform(window.paintDesktop) : new BrowserPlatform()
