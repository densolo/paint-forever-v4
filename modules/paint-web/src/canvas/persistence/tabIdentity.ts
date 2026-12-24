/**
 * Which browser tab this page is, so each tab keeps its own saved drawing.
 *
 * The id lives in `sessionStorage`, which survives a reload and is separate
 * per tab. "Duplicate tab" copies `sessionStorage`, though, so each page
 * also holds a Web Lock named after its id: a page that can't get the lock
 * is a duplicate, takes a new id, and reports the original's id so its
 * drawing can be copied.
 *
 * The desktop app names each window's picture itself instead
 * (`platform/desktopPlatform.ts`).
 */

import { LOG_KEY } from '../engine/callLog'
import { STORAGE_NAME } from './storageName'

const ID_KEY = `${STORAGE_NAME}:tab-id`
const FILE_KEY = `${STORAGE_NAME}:file`
const RESTORE_HASH = '#restore='
const LOCK_PREFIX = `${STORAGE_NAME}:tab:`

export interface TabIdentity {
  tabId: string
  /** Set when this page is a duplicate of a tab that is still open. */
  duplicateOf: string | null
}

/**
 * Claims `stored` as this page's tab id if no other open page holds it;
 * otherwise (a duplicated tab, or no id yet) a new id, reporting the one it
 * copies from. Called once per page, through the platform (`platform/`).
 */
export async function claimTabId(stored: string | null): Promise<TabIdentity> {
  if (stored && (await holdLock(stored))) return { tabId: stored, duplicateOf: null }
  const tabId = crypto.randomUUID()
  await holdLock(tabId)
  return { tabId, duplicateOf: stored }
}

/**
 * The address that opens a closed tab's picture (File > Restore closed
 * picture). The id is in the hash, which browsers never send to a server.
 */
export function restoreUrl(tabId: string, from = location.href): string {
  const url = new URL(from)
  url.hash = RESTORE_HASH + encodeURIComponent(tabId)
  return url.href
}

/**
 * A page opened with `restoreUrl` becomes the closed tab: it takes its id, and
 * drops what `sessionStorage` holds of the picture this tab showed before.
 */
function takeRestoredId(): void {
  if (typeof location === 'undefined' || !location.hash.startsWith(RESTORE_HASH)) return
  sessionStorage.setItem(ID_KEY, decodeURIComponent(location.hash.slice(RESTORE_HASH.length)))
  sessionStorage.removeItem(LOG_KEY)
  sessionStorage.removeItem(FILE_KEY)
  // Off the address, so a reload or a copied link doesn't restore again.
  history.replaceState(history.state, '', location.pathname + location.search)
}

/** A browser tab's identity: the id in `sessionStorage`, kept across reloads. */
export async function sessionTabIdentity(): Promise<TabIdentity> {
  takeRestoredId()
  const identity = await claimTabId(sessionStorage.getItem(ID_KEY))
  sessionStorage.setItem(ID_KEY, identity.tabId)
  return identity
}

/**
 * Takes the tab's lock and holds it until the page goes away. Returns false
 * if another page holds it. Without the Web Locks API, assumes no duplicate.
 */
function holdLock(tabId: string): Promise<boolean> {
  if (!navigator.locks) return Promise.resolve(true)
  return new Promise((resolve) => {
    navigator.locks.request(LOCK_PREFIX + tabId, { ifAvailable: true }, (lock) => {
      resolve(lock !== null)
      // Returning a promise that never settles keeps the lock for the page's life.
      return lock ? new Promise<void>(() => {}) : undefined
    })
  })
}

/** The tab ids whose pages are open right now (their locks are held). */
export async function openTabIds(): Promise<Set<string>> {
  if (!navigator.locks) return new Set()
  const { held = [] } = await navigator.locks.query()
  return new Set(
    held.flatMap((lock) => (lock.name?.startsWith(LOCK_PREFIX) ? [lock.name.slice(LOCK_PREFIX.length)] : [])),
  )
}
