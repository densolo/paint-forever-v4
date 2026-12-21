/** Keyboard shortcut labels in the platform's style (every label goes through `shortcut`). */

/** Whether the keyboard is an Apple one (macOS, iPadOS, iOS). */
export const isApple: boolean =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent)

/**
 * A shortcut label in the platform's style: `Ctrl+Shift+X` stays as written
 * on Windows and Linux and becomes `⇧⌘X` on Apple keyboards; `Ctrl+Y` (redo)
 * becomes `⇧⌘Z`, the Mac's redo.
 */
export function shortcut(label: string, apple = isApple): string {
  if (!apple || !label.startsWith('Ctrl+')) return label
  if (label === 'Ctrl+Y') return '⇧⌘Z'
  const parts = label.split('+').slice(1)
  const key = parts.pop() ?? ''
  const shift = parts.includes('Shift') ? '⇧' : ''
  const named: Record<string, string> = { Plus: '+', Minus: '−' }
  return `${shift}⌘${named[key] ?? key}`
}

