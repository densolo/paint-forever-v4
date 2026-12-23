import { describe, expect, it } from 'vitest'
import { PointerFilter } from '../pointerFilter'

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
    f.release(pen(1))
    expect(f.down(finger(2))).toBe('start')
  })

  it('starts over when the pen or mouse goes down again without a pointer-up', () => {
    const f = new PointerFilter()
    f.down(pen(1))
    expect(f.down(pen(3))).toBe('start') // pen 1's up was lost
    expect(f.owns(pen(3))).toBe(true)
    expect(f.owns(pen(1))).toBe(false)
    const m = new PointerFilter()
    m.down(mouse)
    expect(m.down(mouse)).toBe('start')
  })

  it('turns two fingers into a view gesture while the stroke is young', () => {
    const f = new PointerFilter()
    f.down(finger(1))
    expect(f.down(finger(2), { canPinch: true })).toBe('view')
    expect(f.viewing).toEqual([1, 2])
    expect(f.owns(finger(1))).toBe(false)
    expect(f.down(finger(3), { canPinch: true })).toBe('ignore')
    f.release(finger(1))
    expect(f.viewing).toEqual([2]) // the finger left over doesn't draw
    expect(f.owns(finger(2))).toBe(false)
    expect(f.down(finger(4))).toBe('view') // and can pinch again
    f.release(finger(2))
    f.release(finger(4))
    expect(f.busy).toBe(false)
    expect(f.down(finger(5))).toBe('start')
  })

  it('moves the view with a finger beside the canvas', () => {
    const f = new PointerFilter()
    expect(f.down(mouse, { outside: true })).toBe('ignore')
    expect(f.busy).toBe(false)
    expect(f.down(finger(1), { outside: true })).toBe('view')
    expect(f.down(finger(2))).toBe('view') // the second one on the canvas
    expect(f.viewing).toEqual([1, 2])
  })

  it('lets a pen take over from two palm contacts', () => {
    const f = new PointerFilter()
    f.down(finger(1))
    f.down(finger(2), { canPinch: true })
    expect(f.down(pen(3))).toBe('replace')
    expect(f.viewing).toEqual([])
    expect(f.owns(pen(3))).toBe(true)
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
