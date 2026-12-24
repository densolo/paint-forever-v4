import { useState } from 'react'
import { EXTENSION, type ImageFormat } from '../../canvas/pixels/files'
import type { CurrentFile } from '../../canvas/persistence/currentFile'

interface SaveDialogProps {
  /** The name and format to start from: the picture's file, or Untitled.png. */
  file: CurrentFile
  onSave: (file: CurrentFile) => void
  onCancel: () => void
}

const TYPES: { format: ImageFormat; label: string }[] = [
  { format: 'png', label: 'PNG (*.png)' },
  { format: 'jpeg', label: 'JPEG (*.jpg)' },
]

/**
 * Save as… in a browser: a file name and type, then Download. The same dialog
 * in every browser; the file goes to the browser's downloads folder.
 */
export function SaveDialog({ file, onSave, onCancel }: SaveDialogProps) {
  const [base, setBase] = useState(file.base)
  const [format, setFormat] = useState<ImageFormat>(file.format)
  // A name typed with its extension ("photo.jpg") picks that type.
  const changeName = (value: string) => {
    const match = /\.(png|jpe?g)$/i.exec(value)
    if (match) setFormat(match[1].toLowerCase() === 'png' ? 'png' : 'jpeg')
    setBase(value)
  }
  const cleanBase = base.replace(/\.(png|jpe?g)$/i, '').replace(/[\\/:*?"<>|]/g, '').trim()

  return (
    <div className="dialog-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onCancel()}>
      <form
        className="dialog save-dialog"
        role="dialog"
        aria-label="Save as"
        onSubmit={(e) => {
          e.preventDefault()
          if (cleanBase) onSave({ base: cleanBase, format })
        }}
        onKeyDown={(e) => e.key === 'Escape' && onCancel()}
      >
        <h2>Save as</h2>
        <label className="field">
          File name:
          <span className="file-name">
            <input type="text" value={base} onChange={(e) => changeName(e.target.value)} autoFocus onFocus={(e) => e.target.select()} spellCheck={false} />
            <span className="extension">.{EXTENSION[format]}</span>
          </span>
        </label>
        <label className="field">
          Save as type:
          <select value={format} onChange={(e) => setFormat(e.target.value as ImageFormat)}>
            {TYPES.map((t) => (
              <option key={t.format} value={t.format}>{t.label}</option>
            ))}
          </select>
        </label>
        {format === 'jpeg' && <p className="note">JPEG has no transparency: transparent areas are saved as white.</p>}
        <p className="note">The picture is saved to your downloads folder.</p>
        <div className="buttons">
          <button type="submit" disabled={!cleanBase}>Download</button>
          <button type="button" onClick={onCancel}>Cancel</button>
        </div>
      </form>
    </div>
  )
}
