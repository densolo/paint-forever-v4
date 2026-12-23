import { describe, expect, it } from 'vitest'
import { sanitizeReport } from '../report'

describe('sanitizeReport', () => {
  it('keeps only the allowed fields, clipped', () => {
    const r = sanitizeReport(
      { kind: 'rejection', message: 'boom', stack: 'x'.repeat(5000), build: 'abc1234', path: '/help?token=secret#frag', image: 'data:image/png;base64,AAAA', email: 'a@b.c' },
      'Mozilla/5.0 Test',
    )
    expect(r).toEqual({ kind: 'rejection', message: 'boom', stack: 'x'.repeat(4000), build: 'abc1234', path: '/help', userAgent: 'Mozilla/5.0 Test' })
  })

  it('refuses bodies without a message', () => {
    expect(sanitizeReport(null, null)).toBeNull()
    expect(sanitizeReport('boom', null)).toBeNull()
    expect(sanitizeReport({ message: '   ' }, null)).toBeNull()
    expect(sanitizeReport({ message: 42 }, null)).toBeNull()
  })

  it('defaults unknown kinds to error and drops odd paths', () => {
    const r = sanitizeReport({ kind: 'other', message: 'm', path: 'https://evil.example/x' }, null)
    expect(r).toMatchObject({ kind: 'error', path: '', stack: '', build: '', userAgent: '' })
  })
})
