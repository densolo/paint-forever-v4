import { describe, expect, it } from 'vitest'
import { PointerFilter } from './pointerFilter'

const finger = (id: number) => ({ pointerId: id, pointerType: 'touch' })
const pen = (id: number) => ({ pointerId: id, pointerType: 'pen' })
const mouse = { pointerId: 1, pointerType: 'mouse' }

describe('PointerFilter', () => {
  it('lets the first pointer own the gesture until it lifts', () => {
    const f = new PointerFilter()
    expect(f.down(finger(1))).toBe('start')
    expect(f.owns(finger(1))).toBe(true)
    expect(f.down(finger(2))).toBe('ignore') // a second finger or a palm
    expect(f.owns(finger(2))).toBe(false)
    f.release(finger(2)) // lifting an ignored finger changes nothing
    expect(f.owns(finger(1))).toBe(true)
    f.release(finger(1))
    expect(f.busy).toBe(false)
    expect(f.down(finger(2))).toBe('start')
  })

  it('lets a pen replace a finger stroke (palm rejection)', () => {
    const f = new PointerFilter()
    f.down(finger(1)) // the palm lands first
    expect(f.down(pen(2))).toBe('replace')
    expect(f.owns(pen(2))).toBe(true)
    expect(f.owns(finger(1))).toBe(false)
  })

  it('ignores fingers while the pen draws', () => {
    const f = new PointerFilter()
    f.down(pen(1))
    expect(f.down(finger(2))).toBe('ignore')
    expect(f.down(pen(3))).toBe('ignore')
    f.release(pen(1))
    expect(f.down(finger(2))).toBe('start')
  })

  it('treats the mouse as a single pointer', () => {
    const f = new PointerFilter()
    expect(f.down(mouse)).toBe('start')
    expect(f.owns(mouse)).toBe(true)
    f.release(mouse)
    expect(f.busy).toBe(false)
    expect(f.down(mouse)).toBe('start')
  })
})
