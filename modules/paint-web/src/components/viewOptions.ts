import { STORAGE_NAME } from '../canvas/persistence/storageName'
import type { ViewOptions } from './ui'

const KEY = `${STORAGE_NAME}:view`

const DEFAULTS: ViewOptions = { rulers: false, gridlines: false, statusBar: true }

/** The View tab's checkboxes as they were last left: a preference, so shared by all tabs and kept for good. */
export function loadViewOptions(): ViewOptions {
  const view = { ...DEFAULTS }
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    if (typeof stored !== 'object' || stored === null) return view
    for (const name of Object.keys(DEFAULTS) as (keyof ViewOptions)[]) {
      const value = (stored as Partial<Record<keyof ViewOptions, unknown>>)[name]
      if (typeof value === 'boolean') view[name] = value
    }
  } catch {
    // No storage, or broken: the defaults.
  }
  return view
}

export function saveViewOptions(view: ViewOptions): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(view))
  } catch {
    // No storage: the choice lasts until the page is closed.
  }
}
