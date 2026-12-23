import { beforeEach, describe, expect, it } from 'vitest'
import { CallLog } from '../callLog'

// Minimal stand-ins for the browser globals CallLog uses.
class MemoryStorage {
  private items = new Map<string, string>()
  getItem(key: string) {
    return this.items.get(key) ?? null
  }
  setItem(key: string, value: string) {
    this.items.set(key, value)
  }
  removeItem(key: string) {
    this.items.delete(key)
  }
}

const listeners = new Map<string, () => void>()

beforeEach(() => {
  Object.assign(globalThis, {
    sessionStorage: new MemoryStorage(),
    window: {
      addEventListener: (type: string, fn: () => void) => listeners.set(type, fn),
      removeEventListener: (type: string) => listeners.delete(type),
    },
  })
})

describe('CallLog', () => {
  it('survives a reload through pagehide', () => {
    const log = new CallLog()
    log.record(1, ['begin', 1, 2, 0])
    log.record(2, ['end', 1, 2])
    listeners.get('pagehide')!() // the page goes away before the debounce fires

    const next = new CallLog()
    expect(next.load()).toEqual([
      [1, ['begin', 1, 2, 0]],
      [2, ['end', 1, 2]],
    ])
  })

  it('trims entries a snapshot includes and keeps recording after them', () => {
    const log = new CallLog()
    log.record(1, ['undo'])
    log.record(2, ['redo'])
    log.record(3, ['cancel'])
    log.trim(2)
    log.record(4, ['undo'])
    log.flush()

    expect(new CallLog().load().map(([seq]) => seq)).toEqual([3, 4])
  })

  it('removes the legacy full log', () => {
    sessionStorage.setItem('paint-forever:call-log', '[]')
    new CallLog()
    expect(sessionStorage.getItem('paint-forever:call-log')).toBeNull()
  })

  it('treats a corrupt tail as empty', () => {
    sessionStorage.setItem('paint-forever:log-tail', '{not json')
    expect(new CallLog().load()).toEqual([])
  })
})
