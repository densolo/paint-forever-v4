/**
 * The prefix of everything the app keeps in the browser. The staging copy
 * (GitHub Pages, under `/staging/`) shares its origin, and so its storage,
 * with the production copy next to it: a name of its own keeps a build that
 * is still being tried out away from the drawings of the released one.
 */
export function storageName(pathname: string): string {
  return pathname.includes('/staging/') ? 'paint-forever-staging' : 'paint-forever'
}

export const STORAGE_NAME = storageName(typeof location === 'undefined' ? '/' : location.pathname)
