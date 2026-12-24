import { useEffect, useState } from 'react'
import { closedPictures, loadThumbnail } from '../../canvas/persistence/closedPictures'
import { fileName, UNTITLED } from '../../canvas/persistence/currentFile'
import { openPersistence } from '../../canvas/persistence/session'
import type { Manifest } from '../../canvas/persistence/snapshotStore'
import { openTabIds } from '../../canvas/persistence/tabIdentity'
import type { Pixels } from '../../canvas/pixels/files'

interface RestoreDialogProps {
  /** Opens the picture with this id. */
  onRestore: (id: string) => void
  onClose: () => void
}

interface Item {
  manifest: Manifest
  /** The thumbnail as a data URL. */
  url: string
}

/**
 * File > Restore closed picture: thumbnails of the pictures whose tabs or
 * windows were closed. They appear one by one as they load, since each comes
 * from a whole saved picture. Blank pictures are left out.
 */
export function RestoreDialog({ onRestore, onClose }: RestoreDialogProps) {
  const [items, setItems] = useState<Item[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const session = await openPersistence()
      if (!session) return
      const open = new Set([session.tabId, ...(await openTabIds())])
      for (const manifest of await closedPictures(session.store, open)) {
        const thumbnail = await loadThumbnail(session.store, manifest)
        if (cancelled) return
        if (thumbnail) setItems((list) => [...list, { manifest, url: toDataUrl(thumbnail) }])
      }
    })()
      .catch((error) => console.warn('[restore] could not list the closed pictures', error))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
      setItems([])
    }
  }, [])

  const remove = async (ids: string[], question: string) => {
    if (!confirm(question)) return
    const session = await openPersistence()
    // One may have been opened in another tab meanwhile: that one stays.
    const open = await openTabIds()
    for (const id of ids) if (!open.has(id)) await session?.store.delete(id)
    setItems((list) => list.filter((item) => !ids.includes(item.manifest.tabId)))
  }

  return (
    <div className="dialog-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog restore-dialog" role="dialog" aria-labelledby="restore-title" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <h2 id="restore-title">Restore closed picture</h2>
        <ul className="closed-pictures">
          {items.map(({ manifest, url }) => {
            const name = manifest.file ? fileName(manifest.file) : UNTITLED
            return (
              <li key={manifest.tabId}>
                <button type="button" className="closed-picture" onClick={() => onRestore(manifest.tabId)}>
                  <span className="thumbnail"><img src={url} alt="" /></span>
                  <span className="name">{name}</span>
                  <span className="details">{when(manifest.savedAt)}, {manifest.width} × {manifest.height}</span>
                </button>
                <button
                  type="button"
                  className="remove"
                  title="Delete"
                  aria-label={`Delete ${name}`}
                  onClick={() => void remove([manifest.tabId], `Delete ${name}? This can't be undone.`)}
                >
                  ×
                </button>
              </li>
            )
          })}
        </ul>
        {items.length === 0 && <p className="empty" role="status">{loading ? 'Looking for closed pictures…' : 'No closed pictures.'}</p>}
        <p className="note">Closed pictures are kept on this device for 7 days.</p>
        <div className="buttons">
          {items.length > 1 && !loading && (
            <button
              type="button"
              className="delete-all"
              onClick={() => void remove(items.map((i) => i.manifest.tabId), `Delete all ${items.length} closed pictures? This can't be undone.`)}
            >
              Delete all
            </button>
          )}
          <button type="button" onClick={onClose} autoFocus>Close</button>
        </div>
      </div>
    </div>
  )
}

/** "Today, 14:05", or the date and time. */
function when(time: number): string {
  const date = new Date(time)
  const clock = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  const today = date.toDateString() === new Date().toDateString()
  return `${today ? 'Today' : date.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${clock}`
}

function toDataUrl({ width, height, pixels }: Pixels): string {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0)
  return canvas.toDataURL()
}
