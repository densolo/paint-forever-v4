import { beforeEach, expect, it } from 'vitest'
import { TRANSPARENT } from '../../../canvas/pixels/codec'
import { loadCustomColors, saveCustomColors, withCustomColor } from '../customColors'
import { CUSTOM_SLOTS } from '../palette'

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

it('takes palette colors too, but not the transparent one', () => {
  expect(withCustomColor(['#123456'], '#ff0000')).toEqual(['#ff0000', '#123456'])
  expect(withCustomColor(['#123456'], TRANSPARENT)).toEqual(['#123456'])
})

it('comes back after a reload, without broken entries', () => {
  expect(loadCustomColors()).toEqual([])
  saveCustomColors(['#123456', 'red', '#ABCDEF', '#abcdef'])
  expect(loadCustomColors()).toEqual(['#123456', '#abcdef'])
})
