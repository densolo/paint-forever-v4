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

  it('stops writing a log that does not fit until entries are dropped', async () => {
    let tries = 0
    const store = sessionStorage.setItem.bind(sessionStorage)
    sessionStorage.setItem = (key, value) => {
      tries++
      if (value.length > 100) throw new Error('quota')
      store(key, value)
    }
    const log = new CallLog()
    const pause = () => new Promise((resolve) => setTimeout(resolve, 350))
    log.record(1, ['paste', 0, 0, 1, 1, 'x'.repeat(200)])
    await pause()
    log.record(2, ['point', 1, 1])
    await pause()
    expect(tries).toBe(1)

    log.trim(1)
    expect(new CallLog().load()).toEqual([[2, ['point', 1, 1]]])
    log.record(3, ['point', 2, 2])
    await pause()
    expect(tries).toBe(3)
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
