import { describe, expect, it } from 'vitest'
import { isNoise, MAX_REPORTS, toReport, type ClientReport } from '../errorReporting'

describe('error reports', () => {
  it('builds a report from an Error', () => {
    const r = toReport('error', new TypeError('x is undefined'), 'ignored', 'abc1234', '/')
    expect(r).toMatchObject({ kind: 'error', message: 'TypeError: x is undefined', build: 'abc1234', path: '/' })
    expect(r?.stack).toContain('x is undefined')
  })

  it('uses the event message when there is no Error object', () => {
    expect(toReport('rejection', undefined, 'Unhandled promise rejection', 'b', '/')?.message).toBe('Unhandled promise rejection')
    expect(toReport('rejection', 'plain string', 'fallback', 'b', '/')?.message).toBe('plain string')
  })

  it('skips noise from other origins and extensions', () => {
    expect(isNoise('Script error.', '')).toBe(true)
    expect(isNoise('ResizeObserver loop completed with undelivered notifications.', '')).toBe(true)
    expect(isNoise('boom', 'at x (chrome-extension://abc/content.js:1:1)')).toBe(true)
    expect(isNoise('boom', 'at x (https://paint-forever.dc8.app/assets/index.js:1:1)')).toBe(false)
    expect(toReport('error', undefined, 'Script error.', 'b', '/')).toBeNull()
  })

  it('sends each message once, at most MAX_REPORTS per page', async () => {
    const listeners: Record<string, (e: unknown) => void> = {}
    const win = globalThis.window as unknown as { addEventListener: unknown; removeEventListener: unknown }
    const saved = { add: win.addEventListener, remove: win.removeEventListener }
    win.addEventListener = (type: string, fn: (e: unknown) => void) => (listeners[type] = fn)
    win.removeEventListener = () => {}
    ;(globalThis as { location?: unknown }).location ??= { pathname: '/' }
    try {
      const { installErrorReporting } = await import('../errorReporting')
      const sent: ClientReport[] = []
      const stop = installErrorReporting('b', (r) => sent.push(r))
      for (let i = 0; i < 10; i++) listeners.error({ error: new Error(`e${i % 7}`), message: '' })
      listeners.error({ error: new Error('e0'), message: '' })
      expect(sent.map((r) => r.message)).toEqual(['Error: e0', 'Error: e1', 'Error: e2', 'Error: e3', 'Error: e4'])
      expect(sent).toHaveLength(MAX_REPORTS)
      stop()
    } finally {
      win.addEventListener = saved.add
      win.removeEventListener = saved.remove
    }
  })
})
