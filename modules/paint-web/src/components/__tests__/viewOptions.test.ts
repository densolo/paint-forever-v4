import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { loadViewOptions, saveViewOptions } from '../viewOptions'

const DEFAULTS = { rulers: false, gridlines: false, statusBar: true }
let stored: string | null

beforeEach(() => {
  stored = null
  vi.stubGlobal('localStorage', { getItem: () => stored, setItem: (_: string, value: string) => (stored = value) })
})
afterEach(() => vi.unstubAllGlobals())

it('starts with only the status bar and comes back as it was left', () => {
  expect(loadViewOptions()).toEqual(DEFAULTS)
  saveViewOptions({ rulers: true, gridlines: true, statusBar: false })
  expect(loadViewOptions()).toEqual({ rulers: true, gridlines: true, statusBar: false })
})

it('falls back to the defaults for broken or missing entries', () => {
  stored = '{"rulers":"yes","gridlines":true}'
  expect(loadViewOptions()).toEqual({ ...DEFAULTS, gridlines: true })
  for (stored of ['null', '3', 'nonsense']) expect(loadViewOptions()).toEqual(DEFAULTS)
  vi.stubGlobal('localStorage', undefined)
  expect(loadViewOptions()).toEqual(DEFAULTS)
  expect(() => saveViewOptions(DEFAULTS)).not.toThrow()
})
