import { Rotation, type Engine } from '../canvas/engine'
import { zoomIn, zoomOut } from '../canvas/zoom'
import type { MenuCommandResult } from '../platform'
import * as commands from './commands'
import { openHelp, type UiTool, type ViewOptions } from './ui'

/** What the platform's menu bar commands need from the main window. */
export interface MenuContext {
  engine: Engine
  commitText: () => void
  setUiTool: (tool: UiTool) => void
  setZoom: (update: (zoom: number) => number) => void
  setView: (update: (view: ViewOptions) => ViewOptions) => void
  openResize: () => void
}

const ROTATIONS: Record<string, Rotation> = {
  'rotate-right': Rotation.Right,
  'rotate-left': Rotation.Left,
  'rotate-180': Rotation.Half,
  'flip-vertical': Rotation.FlipVertical,
  'flip-horizontal': Rotation.FlipHorizontal,
}

/** The text field being edited (the text tool's box), if focus is in one. */
function focusedField(): HTMLTextAreaElement | HTMLInputElement | null {
  const el = document.activeElement
  return el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement ? el : null
}

/** Replaces the field's selection with `text` the way typing would, so React sees the change. */
function replaceSelection(field: HTMLTextAreaElement | HTMLInputElement, text: string): void {
  field.setRangeText(text, field.selectionStart ?? field.value.length, field.selectionEnd ?? field.value.length, 'end')
  field.dispatchEvent(new Event('input', { bubbles: true }))
}

/**
 * Runs a command from the platform's menu bar (`Platform.onMenuCommand`; the Mac app). In a
 * text field, the edit commands act on its text, as in any Mac app; elsewhere
 * on the picture. Copy and Cut return what the platform puts on the clipboard;
 * the platform answers Paste with `pasteImage` or `pasteText`.
 */
export async function runMenuCommand(ctx: MenuContext, command: string, arg?: string): Promise<MenuCommandResult> {
  const { engine } = ctx
  const field = focusedField()
  const rotation = ROTATIONS[command]
  if (rotation !== undefined) {
    engine.rotate(rotation)
    return null
  }
  switch (command) {
    case 'new':
    case 'newPicture':
      commands.newFile(engine)
      return null
    case 'open':
      await commands.openFile(engine)
      return null
    case 'save':
      await commands.saveFile(engine)
      return null
    case 'undo':
    case 'redo':
      if (field) document.execCommand(command)
      else if (command === 'undo') engine.undo()
      else engine.redo()
      return null
    case 'copy':
    case 'cut': {
      if (field) {
        const text = field.value.slice(field.selectionStart ?? 0, field.selectionEnd ?? 0)
        if (!text) return null
        if (command === 'cut') replaceSelection(field, '')
        return { kind: 'text', text }
      }
      const png = await commands.selectionPng(engine)
      if (!png) return null
      if (command === 'cut') engine.deleteSelection()
      return { kind: 'image', png }
    }
    case 'pasteImage':
      if (!arg) return null
      ctx.commitText()
      ctx.setUiTool(null)
      await commands.pastePng(engine, arg)
      return null
    case 'pasteText':
      if (field && arg) replaceSelection(field, arg)
      return null
    case 'selectAll':
      if (field) field.select()
      else {
        ctx.setUiTool(null)
        engine.selectAll()
      }
      return null
    case 'delete':
      if (field) replaceSelection(field, '')
      else if (engine.getState().hasSelection) engine.deleteSelection()
      return null
    case 'crop':
      engine.crop()
      return null
    case 'resize':
      ctx.openResize()
      return null
    case 'zoomIn':
      ctx.setZoom(zoomIn)
      return null
    case 'zoomOut':
      ctx.setZoom(zoomOut)
      return null
    case 'rulers':
      ctx.setView((v) => ({ ...v, rulers: !v.rulers }))
      return null
    case 'gridlines':
      ctx.setView((v) => ({ ...v, gridlines: !v.gridlines }))
      return null
    case 'statusBar':
      ctx.setView((v) => ({ ...v, statusBar: !v.statusBar }))
      return null
    case 'help':
      openHelp()
      return null
    default:
      throw new Error(`unknown desktop command ${JSON.stringify(command)}`)
  }
}
