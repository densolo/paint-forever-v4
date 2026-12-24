import type { Pixels } from '../pixels/files'
import { isUnsaved } from './currentFile'
import type { Manifest, SnapshotStore } from './snapshotStore'
import { tileAt } from './tiles'

/**
 * The pictures of closed tabs and windows, for File > Restore closed picture.
 * Closing one leaves its records in IndexedDB until `SnapshotStore.cleanup`
 * deletes them, so there is nothing more to save: this only lists them and
 * makes thumbnails from their tiles.
 */

/** The largest side of a thumbnail, in pixels (shown at half that on Retina screens). */
export const THUMBNAIL_SIZE = 320

/** Pictures that no open page shows, the latest first, without those whose file has everything. */
export async function closedPictures(store: SnapshotStore, openIds: ReadonlySet<string>): Promise<Manifest[]> {
  const manifests = await store.manifests()
  return manifests.filter((m) => !openIds.has(m.tabId) && !(m.file && !isUnsaved(m, m.file))).sort((a, b) => b.savedAt - a.savedAt)
}

/** A small version of a saved picture, or null if it is blank (all white or all transparent). */
export async function loadThumbnail(store: SnapshotStore, manifest: Manifest): Promise<Pixels | null> {
  return makeThumbnail(manifest, await store.tiles(manifest.tabId))
}

/**
 * Shrinks a picture given as tiles so that it fits `max` x `max`. Every pixel
 * counts (an average, weighted by opacity), so thin lines stay visible.
 */
export function makeThumbnail(
  { width, height, tileSize }: Pick<Manifest, 'width' | 'height' | 'tileSize'>,
  tiles: ReadonlyMap<number, Uint8Array>,
  max = THUMBNAIL_SIZE,
): Pixels | null {
  const scale = Math.min(1, max / width, max / height)
  const w = Math.max(1, Math.round(width * scale))
  const h = Math.max(1, Math.round(height * scale))
  const sums = new Float64Array(w * h * 4)
  const counts = new Uint32Array(w * h)
  let blank = true
  for (const [index, data] of tiles) {
    const tile = tileAt(index, width, height, tileSize)
    if (tile.w <= 0 || tile.h <= 0 || data.length !== tile.w * tile.h * 4) continue
    let i = 0
    for (let y = 0; y < tile.h; y++) {
      const row = Math.min(h - 1, Math.floor((tile.y + y) * scale)) * w
      for (let x = 0; x < tile.w; x++, i += 4) {
        const cell = row + Math.min(w - 1, Math.floor((tile.x + x) * scale))
        const a = data[i + 3]
        const white = data[i] + data[i + 1] + data[i + 2] === 765
        if (a !== 0 && !white) blank = false
        sums[cell * 4] += data[i] * a
        sums[cell * 4 + 1] += data[i + 1] * a
        sums[cell * 4 + 2] += data[i + 2] * a
        sums[cell * 4 + 3] += a
        counts[cell]++
      }
    }
  }
  if (blank) return null
  const pixels = new Uint8Array(w * h * 4)
  for (let c = 0; c < counts.length; c++) {
    const alpha = sums[c * 4 + 3]
    if (alpha === 0) continue
    for (let k = 0; k < 3; k++) pixels[c * 4 + k] = Math.round(sums[c * 4 + k] / alpha)
    pixels[c * 4 + 3] = Math.round(alpha / counts[c])
  }
  return { width: w, height: h, pixels }
}
