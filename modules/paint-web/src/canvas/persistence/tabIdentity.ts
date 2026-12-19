/**
 * Which browser tab this page is, so each tab keeps its own saved drawing.
 *
 * The id lives in `sessionStorage`, which survives a reload and is separate
 * per tab. "Duplicate tab" copies `sessionStorage`, though, so each page
 * also holds a Web Lock named after its id: a page that can't get the lock
 * is a duplicate, takes a new id, and reports the original's id so its
 * drawing can be copied.
 */

const ID_KEY = 'paint-forever:tab-id'
const LOCK_PREFIX = 'paint-forever:tab:'

export interface TabIdentity {
  tabId: string
  /** Set when this page is a duplicate of a tab that is still open. */
  duplicateOf: string | null
}

let identity: Promise<TabIdentity> | null = null

/** Resolved once per page (the tab is page-wide by nature). */
export function getTabIdentity(): Promise<TabIdentity> {
  identity ??= resolveIdentity()
  return identity
}

async function resolveIdentity(): Promise<TabIdentity> {
  const stored = sessionStorage.getItem(ID_KEY)
  if (stored && (await holdLock(stored))) return { tabId: stored, duplicateOf: null }

  const tabId = crypto.randomUUID()
  sessionStorage.setItem(ID_KEY, tabId)
  await holdLock(tabId)
  return { tabId, duplicateOf: stored }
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
