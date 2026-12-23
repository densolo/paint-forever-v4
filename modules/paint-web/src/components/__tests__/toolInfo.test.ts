import { describe, expect, it } from 'vitest'
import { Tool } from '../../canvas/engine/engine'
import { toolInfo } from '../toolInfo'

describe('toolInfo', () => {
  it('names every core tool', () => {
    const tools = Object.values(Tool).filter((t): t is Tool => typeof t === 'number' && t !== Tool.None)
    for (const tool of tools) expect(toolInfo(tool, null), Tool[tool]).not.toBeNull()
  })

  it('names the web-layer tool while one is active', () => {
    expect(toolInfo(Tool.None, 'text')?.name).toBe('Text')
    expect(toolInfo(Tool.None, 'magnifier')?.name).toBe('Magnifier')
  })
})
