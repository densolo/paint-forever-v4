import { beforeEach, expect, it } from 'vitest'
import { TRANSPARENT } from '../canvas/codec'
import { loadCustomColors, saveCustomColors, withCustomColor } from './customColors'
import { CUSTOM_SLOTS } from './palette'

beforeEach(() => sessionStorage.clear())

it('puts the chosen color first, once, and keeps the newest ones', () => {
  let list: string[] = []
  for (let i = 0; i < 12; i++) list = withCustomColor(list, `#1234${10 + i}`)
  expect(list).toHaveLength(CUSTOM_SLOTS)
  expect(list[0]).toBe('#123421')
  list = withCustomColor(list, '#123415')
  expect(list[0]).toBe('#123415')
  expect(list).toHaveLength(CUSTOM_SLOTS)
  expect(new Set(list).size).toBe(CUSTOM_SLOTS)
})

it('leaves out palette colors and the transparent one', () => {
  expect(withCustomColor([], '#ff0000')).toEqual([])
  expect(withCustomColor([], TRANSPARENT)).toEqual([])
})

it('comes back after a reload, without broken entries', () => {
  expect(loadCustomColors()).toEqual([])
  saveCustomColors(['#123456', 'red', '#ABCDEF', '#abcdef'])
  expect(loadCustomColors()).toEqual(['#123456', '#abcdef'])
})
