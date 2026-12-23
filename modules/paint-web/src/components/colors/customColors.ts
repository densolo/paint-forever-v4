import { TRANSPARENT } from '../../canvas/pixels/codec'
import { STORAGE_NAME } from '../../canvas/persistence/storageName'
import { CUSTOM_SLOTS } from './palette'

const KEY = `${STORAGE_NAME}:custom-colors`

/**
 * The custom row after a color was chosen in Edit colors: that one first.
 * Palette colors count too: a row that sometimes doesn't change is confusing.
 */
export function withCustomColor(list: string[], hex: string): string[] {
  if (hex === TRANSPARENT) return list
  return [hex, ...list.filter((c) => c !== hex)].slice(0, CUSTOM_SLOTS)
}

/** This tab's custom colors: they survive a reload and File > New, as in Paint until it is closed. */
export function loadCustomColors(): string[] {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? '[]')
    if (!Array.isArray(stored)) return []
    return stored.filter((c): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/.test(c)).slice(0, CUSTOM_SLOTS)
  } catch {
    return []
  }
}

export function saveCustomColors(list: string[]): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    // No storage: the colors last until the page is closed.
  }
}
