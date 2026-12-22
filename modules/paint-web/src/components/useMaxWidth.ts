import { useCallback, useSyncExternalStore } from 'react'

/** Whether the window is at most `px` wide: ribbon groups fold into one
 * button below their width, as MS Paint's do. */
export function useMaxWidth(px: number): boolean {
  const media = `(max-width: ${px}px)`
  const subscribe = useCallback(
    (onChange: () => void) => {
      const query = window.matchMedia(media)
      query.addEventListener('change', onChange)
      return () => query.removeEventListener('change', onChange)
    },
    [media],
  )
  return useSyncExternalStore(subscribe, () => window.matchMedia(media).matches, () => false)
}
