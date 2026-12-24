import type { CurrentFile } from './currentFile'
import { STORAGE_NAME } from './storageName'
import type { Settings } from '../engine/engine'
import type { HistoryLayout, Step } from '../engine/history'

/**
 * Saved documents in IndexedDB, one per browser tab.
 *
 * - `manifests` (key: tabId): size, tile size, the history layout, `seq`.
 * - `tiles` (key: [tabId, index]): image tiles as RGBA bytes.
 * - `steps` (key: [tabId, id]): undo steps.
 *
 * A save writes all three in one transaction, so it lands completely or not
 * at all.
 */

export interface Manifest extends HistoryLayout {
  tabId: string
  width: number
  height: number
  tileSize: number
  /** The number of actions this snapshot includes. */
  seq: number
  savedAt: number
  /** Tool, colors and sizes (absent in saves from before they were stored). */
  settings?: Settings
  /** The picture's file name, if it has one. */
  file?: CurrentFile | null
}

export interface Snapshot {
  manifest: Manifest
  tiles: Map<number, Uint8Array>
  steps: Step[]
}

export interface SnapshotDelta {
  manifest: Manifest
  tiles: { index: number; pixels: Uint8Array }[]
  put: Step[]
  deleted: number[]
  /** Delete the tab's old tiles first (the image size changed). */
  replaceTiles?: boolean
}

const DB_NAME = STORAGE_NAME
const DB_VERSION = 1
const STORES = ['manifests', 'tiles', 'steps'] as const

export class SnapshotStore {
  private readonly db: IDBDatabase

  private constructor(db: IDBDatabase) {
    this.db = db
  }

  /** Opens the database. Rejects where IndexedDB is unavailable. */
  static open(): Promise<SnapshotStore> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION)
      request.onupgradeneeded = () => {
        const db = request.result
        db.createObjectStore('manifests', { keyPath: 'tabId' })
        db.createObjectStore('tiles')
        db.createObjectStore('steps')
      }
      request.onsuccess = () => resolve(new SnapshotStore(request.result))
      request.onerror = () => reject(request.error)
    })
  }

  async load(tabId: string): Promise<Snapshot | null> {
    const tx = this.db.transaction(STORES, 'readonly')
    const manifest = await req<Manifest | undefined>(tx.objectStore('manifests').get(tabId))
    if (!manifest) return null
    const range = tabRange(tabId)
    const tileKeys = await req<IDBValidKey[]>(tx.objectStore('tiles').getAllKeys(range))
    const tileValues = await req<Uint8Array[]>(tx.objectStore('tiles').getAll(range))
    const steps = await req<Step[]>(tx.objectStore('steps').getAll(range))
    const tiles = new Map(tileKeys.map((key, i) => [(key as [string, number])[1], tileValues[i]]))
    return { manifest, tiles, steps }
  }

  /** Every saved picture's manifest. */
  manifests(): Promise<Manifest[]> {
    return req<Manifest[]>(this.db.transaction('manifests', 'readonly').objectStore('manifests').getAll())
  }

  /** One picture's image tiles, without its undo steps. */
  async tiles(tabId: string): Promise<Map<number, Uint8Array>> {
    const store = this.db.transaction('tiles', 'readonly').objectStore('tiles')
    const range = tabRange(tabId)
    const [keys, values] = await Promise.all([req<IDBValidKey[]>(store.getAllKeys(range)), req<Uint8Array[]>(store.getAll(range))])
    return new Map(keys.map((key, i) => [(key as [string, number])[1], values[i]]))
  }

  save(tabId: string, delta: SnapshotDelta): Promise<void> {
    const tx = this.db.transaction(STORES, 'readwrite')
    const tiles = tx.objectStore('tiles')
    const steps = tx.objectStore('steps')
    if (delta.replaceTiles) tiles.delete(tabRange(tabId))
    for (const { index, pixels } of delta.tiles) tiles.put(pixels, [tabId, index])
    for (const step of delta.put) steps.put(step, [tabId, step.id])
    for (const id of delta.deleted) steps.delete([tabId, id])
    tx.objectStore('manifests').put(delta.manifest)
    return done(tx)
  }

  /** Copies a tab's records to another tab id (for a duplicated tab). */
  async copy(fromTab: string, toTab: string): Promise<void> {
    const snapshot = await this.load(fromTab)
    if (!snapshot) return
    await this.save(toTab, {
      manifest: { ...snapshot.manifest, tabId: toTab },
      tiles: [...snapshot.tiles].map(([index, pixels]) => ({ index, pixels })),
      put: snapshot.steps,
      deleted: [],
    })
  }

  delete(tabId: string): Promise<void> {
    const tx = this.db.transaction(STORES, 'readwrite')
    tx.objectStore('manifests').delete(tabId)
    tx.objectStore('tiles').delete(tabRange(tabId))
    tx.objectStore('steps').delete(tabRange(tabId))
    return done(tx)
  }

  /**
   * Deletes the records of other tabs saved more than `maxAgeMs` ago whose
   * pages are not open. Closed tabs are kept a while, because reopening one
   * (Cmd+Shift+T) restores its tab id, and File > Restore closed picture
   * lists them.
   */
  async cleanup(currentTab: string, openTabs: Set<string>, maxAgeMs: number): Promise<number> {
    const manifests = await this.manifests()
    const cutoff = Date.now() - maxAgeMs
    const stale = manifests.filter(
      (m) => m.tabId !== currentTab && !openTabs.has(m.tabId) && m.savedAt < cutoff,
    )
    for (const m of stale) await this.delete(m.tabId)
    return stale.length
  }
}

/** All keys `[tabId, n]` of one tab. */
function tabRange(tabId: string): IDBKeyRange {
  return IDBKeyRange.bound([tabId, -Infinity], [tabId, Infinity])
}

function req<T>(request: IDBRequest): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result as T)
    request.onerror = () => reject(request.error)
  })
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error ?? new Error('transaction aborted'))
  })
}
