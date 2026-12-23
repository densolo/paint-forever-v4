import { beforeEach, describe, expect, it } from 'vitest'
import { claimTabId, sessionTabIdentity } from '../tabIdentity'

describe('tab identity', () => {
  beforeEach(() => sessionStorage.clear())

  it('makes a new id in a fresh browser tab and keeps it across reloads', async () => {
    const first = await sessionTabIdentity()
    expect(first.duplicateOf).toBeNull()
    expect(sessionStorage.getItem('paint-forever:tab-id')).toBe(first.tabId)
  })

  it('claims a given id when no other page holds it', async () => {
    expect(await claimTabId('window-a')).toEqual({ tabId: 'window-a', duplicateOf: null })
  })

  it('makes a new id when there is none', async () => {
    const { tabId, duplicateOf } = await claimTabId(null)
    expect(tabId).toMatch(/^[0-9a-f-]{36}$/)
    expect(duplicateOf).toBeNull()
  })
})
