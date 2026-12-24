import { describe, expect, it } from 'vitest'
import { hasShortcutKey, shortcut } from '../shortcut'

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

it('hasShortcutKey takes Command on Apple keyboards and Ctrl elsewhere', () => {
  const ctrl = { ctrlKey: true, metaKey: false }
  const meta = { ctrlKey: false, metaKey: true }
  expect([hasShortcutKey(ctrl, true), hasShortcutKey(meta, true)]).toEqual([false, true])
  expect([hasShortcutKey(ctrl, false), hasShortcutKey(meta, false)]).toEqual([true, false])
})
