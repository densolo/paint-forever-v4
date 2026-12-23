import { STORAGE_NAME } from '../persistence/storageName'
import { DEFAULT_ZOOM } from './zoom'

/**
 * The size of a new picture and the zoom it starts at. On the desktop and an
 * iPad it is Paint's 800 × 600 at 100 %. That is wider than a phone, so there
 * a new picture fills the space under the ribbon at 50 %: twice as many
 * pixels as the screen has points, for sharp lines.
 */
export interface Size {
  width: number
  height: number
}

export const DEFAULT_SIZE: Size = { width: 800, height: 600 }

/** The index of 50 %. */
const PHONE_ZOOM = 2
/** The ribbon and the status bar, in CSS pixels. */
const CHROME = 200
/** Space around the picture, with its resize grips. */
const MARGIN = 16

/** The size for a phone's window, in image pixels. */
export function phoneSize(windowWidth: number, windowHeight: number): Size {
  const side = (free: number) => Math.max(200, Math.floor((free - MARGIN) / 5) * 10)
  return { width: side(windowWidth), height: side(windowHeight - CHROME) }
}

/** A phone: the phone ribbon's width (narrow.css) and fingers, so a narrow desktop window isn't one. */
export function isPhone(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 743px) and (pointer: coarse)').matches
}

export function newPictureSize(): Size {
  return isPhone() ? phoneSize(window.innerWidth, window.innerHeight) : DEFAULT_SIZE
}

/** The zoom to show a picture at first: 50 % on a phone if it fits that way and not at 100 %. */
export function startZoom(width: number, phone = isPhone(), windowWidth = window.innerWidth): number {
  return phone && width > windowWidth && width / 2 <= windowWidth ? PHONE_ZOOM : DEFAULT_ZOOM
}

const START_KEY = `${STORAGE_NAME}.start-size`

/**
 * The size this tab's first picture started at. A reload before the first
 * save replays the call log on a new picture, which must have the same size
 * even if the window changed since (a phone was turned, a browser bar hid).
 */
export function startSize(): Size {
  try {
    const stored = JSON.parse(sessionStorage.getItem(START_KEY) ?? 'null') as Size | null
    if (stored && stored.width > 0 && stored.height > 0) return stored
    const size = newPictureSize()
    sessionStorage.setItem(START_KEY, JSON.stringify(size))
    return size
  } catch {
    return newPictureSize() // no storage: no call log to replay either
  }
}
