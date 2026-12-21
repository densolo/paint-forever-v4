import { describe, expect, it } from 'vitest'
import { base64ToBlob, blobToBase64, shortcut } from './desktop'

describe('shortcut', () => {
  it('keeps labels on other keyboards', () => {
    expect(shortcut('Ctrl+S', false)).toBe('Ctrl+S')
    expect(shortcut('Ctrl+Shift+X', false)).toBe('Ctrl+Shift+X')
  })

  it('uses Mac symbols on Apple keyboards', () => {
    expect(shortcut('Ctrl+S', true)).toBe('⌘S')
    expect(shortcut('Ctrl+Shift+X', true)).toBe('⇧⌘X')
    expect(shortcut('Ctrl+Plus', true)).toBe('⌘+')
    expect(shortcut('Ctrl+Minus', true)).toBe('⌘−')
  })

  it("uses the Mac's redo for Ctrl+Y", () => {
    expect(shortcut('Ctrl+Y', true)).toBe('⇧⌘Z')
  })

  it('leaves keys without Ctrl alone', () => {
    expect(shortcut('F1', true)).toBe('F1')
    expect(shortcut('Delete', true)).toBe('Delete')
  })
})

describe('base64', () => {
  it('round-trips bytes', async () => {
    const bytes = new Uint8Array(70_000).map((_, i) => (i * 7) & 0xff)
    const base64 = await blobToBase64(new Blob([bytes]))
    const back = new Uint8Array(await base64ToBlob(base64).arrayBuffer())
    expect(back).toEqual(bytes)
  })
})
