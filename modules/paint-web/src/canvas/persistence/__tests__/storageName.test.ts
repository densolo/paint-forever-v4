import { expect, it } from 'vitest'
import { storageName } from '../storageName'

it('gives the staging copy storage of its own and changes no other name', () => {
  expect(storageName('/paint-forever-v4/staging/')).toBe('paint-forever-staging')
  expect(storageName('/paint-forever-v4/staging/index.html')).toBe('paint-forever-staging')
  for (const path of ['/', '/paint-forever-v4/', '/index.html']) expect(storageName(path)).toBe('paint-forever')
})
