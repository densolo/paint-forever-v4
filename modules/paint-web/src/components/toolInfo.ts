import { Tool } from '../canvas/engine/engine'
import type { UiTool } from './ui'

export interface ToolInfo {
  name: string
  /** What it does, in words that suit a mouse, a finger and a pen. */
  hint: string
}

const CORE: Partial<Record<Tool, ToolInfo>> = {
  [Tool.Pencil]: { name: 'Pencil', hint: 'draws a free-form line' },
  [Tool.Fill]: { name: 'Fill with color', hint: 'fills an area with Color 1' },
  [Tool.Eraser]: { name: 'Eraser', hint: 'erases to Color 2' },
  [Tool.Picker]: { name: 'Color picker', hint: 'takes a color from the picture' },
  [Tool.Line]: { name: 'Line', hint: 'drag to draw a straight line' },
  [Tool.RectSelect]: { name: 'Select', hint: 'drag around the part to move, copy or crop' },
  [Tool.FreeSelect]: { name: 'Free-form select', hint: 'draw around the part to move, copy or crop' },
  [Tool.Brush]: { name: 'Brush', hint: 'paints with the chosen brush' },
  [Tool.Shape]: { name: 'Shape', hint: 'drag to draw the chosen shape' },
}

const WEB: Record<Exclude<UiTool, null>, ToolInfo> = {
  text: { name: 'Text', hint: 'click or drag where the text should go' },
  magnifier: { name: 'Magnifier', hint: 'zooms in where you click' },
}

/** The active tool's name and hint for the status bar: touch screens have no
 * tooltips to tell the icons apart. */
export function toolInfo(tool: Tool, uiTool: UiTool): ToolInfo | null {
  return uiTool ? WEB[uiTool] : (CORE[tool] ?? null)
}
