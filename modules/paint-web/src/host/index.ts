import { BrowserHost } from './browserHost'
import { DesktopHost } from './desktopHost'
import type { Host } from './host'

export type { Host, HostState, MenuCommandResult, MenuCommandRunner } from './host'

/** What this page runs in: the desktop app when it injected `window.paintDesktop`, a browser tab otherwise. */
export const host: Host =
  typeof window !== 'undefined' && window.paintDesktop ? new DesktopHost(window.paintDesktop) : new BrowserHost()
