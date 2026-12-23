import { STORAGE_NAME } from '../../canvas/persistence/storageName'
import { EXTENSION, type ImageFormat } from '../../canvas/pixels/files'

/**
 * The picture's file name: what Save writes and the window title shows. One
 * per tab, in `sessionStorage`, so a reload keeps it.
 */
export interface CurrentFile {
  /** The name without its extension. */
  base: string
  format: ImageFormat
}

const KEY = `${STORAGE_NAME}:file`
export const UNTITLED = 'Untitled'

/** The format a file name implies; PNG for anything we can't write (GIF, BMP...). */
export function formatOf(name: string): ImageFormat {
  return /\.jpe?g$/i.test(name) ? 'jpeg' : 'png'
}

/** A file name without its extension. */
export function baseName(name: string): string {
  const base = name.replace(/\.[^./\\]+$/, '').trim()
  return base || UNTITLED
}

/** The full file name of a picture. */
export function fileName(file: CurrentFile): string {
  return `${file.base}.${EXTENSION[file.format]}`
}

/** The picture's file, or null before it was opened or saved. */
export function currentFile(): CurrentFile | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as CurrentFile | null
    return value && typeof value.base === 'string' && (value.format === 'png' || value.format === 'jpeg') ? value : null
  } catch {
    return null
  }
}

/** Sets (or, with null, forgets) the picture's file, and the title with it. */
export function setCurrentFile(file: CurrentFile | null): void {
  if (file) sessionStorage.setItem(KEY, JSON.stringify(file))
  else sessionStorage.removeItem(KEY)
  showTitle()
}

/** `<name> - Paint`, the way Paint titles its window. */
export function showTitle(): void {
  const file = currentFile()
  document.title = `${file ? fileName(file) : UNTITLED} - Paint`
}
