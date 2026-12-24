import type { Autosaver } from './autosaver'
import { currentFile, setCurrentFile } from './currentFile'
import { SnapshotStore, type Snapshot } from './snapshotStore'
import { platform } from '../../platform'
import { openTabIds } from './tabIdentity'

/** Closed tabs' records are kept this long, for File > Restore closed picture (and Cmd+Shift+T, which restores a tab id). */
const STALE_AFTER_MS = 7 * 24 * 60 * 60 * 1000

export interface PersistenceSession {
  tabId: string
  store: SnapshotStore
  /** This tab's saved document, or `null` on its first load. */
  snapshot: Snapshot | null
  /** What saves this tab's picture (set by EngineProvider). */
  autosaver?: Autosaver
}

let session: Promise<PersistenceSession | null> | null = null

/**
 * Resolves this tab's identity, opens the store and loads the tab's
 * snapshot, once per page. A duplicated tab gets a copy of the original's
 * records first. Resolves to `null` where IndexedDB is unavailable (the
 * app then runs without recovery).
 */
export function openPersistence(): Promise<PersistenceSession | null> {
  session ??= open().catch((error) => {
    console.warn('[persistence] unavailable; reloads will lose the drawing', error)
    return null
  })
  return session
}

async function open(): Promise<PersistenceSession> {
  const [{ tabId, duplicateOf }, store] = await Promise.all([platform.resolveIdentity(), SnapshotStore.open()])
  if (duplicateOf) await store.copy(duplicateOf, tabId)
  const snapshot = await store.load(tabId)
  // A picture restored from a closed tab brings its file name along.
  if (snapshot?.manifest.file && !currentFile()) setCurrentFile(snapshot.manifest.file)
  // Housekeeping in the background; a failure here costs nothing.
  const keep = platform.keptPictures
  void openTabIds()
    .then((open) => store.cleanup(tabId, new Set([...open, ...keep]), STALE_AFTER_MS))
    .catch(() => {})
  return { tabId, store, snapshot }
}

/** Deletes this page's saved picture, just before its window closes: nothing is saved any more. */
export async function deleteOwnPicture(): Promise<void> {
  const own = await openPersistence()
  if (!own) return
  await own.autosaver?.finish()
  await own.store.delete(own.tabId)
}
