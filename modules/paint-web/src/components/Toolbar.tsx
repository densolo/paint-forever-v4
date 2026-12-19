import { useSyncExternalStore } from 'react'
import { Tool } from '../canvas/engine'
import { useEngine } from '../canvas/engineContext'

interface ToolbarProps {
  tool: Tool
  onToolChange: (tool: Tool) => void
  primary: string
  onPrimaryChange: (color: string) => void
  secondary: string
  onSecondaryChange: (color: string) => void
  thickness: number
  onThicknessChange: (size: number) => void
}

const TOOLS: { tool: Tool; label: string }[] = [
  { tool: Tool.Dab, label: 'Dab' },
  { tool: Tool.Fill, label: 'Fill' },
]

export function Toolbar(props: ToolbarProps) {
  const engine = useEngine()
  const history = useSyncExternalStore(engine.subscribe, engine.getHistory)

  return (
    <div className="toolbar">
      <div className="group" role="group" aria-label="Tools">
        {TOOLS.map(({ tool, label }) => (
          <button
            key={tool}
            type="button"
            aria-pressed={props.tool === tool}
            onClick={() => props.onToolChange(tool)}
          >
            {label}
          </button>
        ))}
      </div>
      <label>
        Color 1
        <input
          type="color"
          value={props.primary}
          onChange={(e) => props.onPrimaryChange(e.target.value)}
        />
      </label>
      <label>
        Color 2
        <input
          type="color"
          value={props.secondary}
          onChange={(e) => props.onSecondaryChange(e.target.value)}
        />
      </label>
      <label>
        Size
        <input
          type="range"
          min={1}
          max={40}
          value={props.thickness}
          onChange={(e) => props.onThicknessChange(Number(e.target.value))}
        />
        {props.thickness}px
      </label>
      <div className="group" role="group" aria-label="History">
        <button type="button" disabled={!history.canUndo} onClick={() => engine.undo()} title="Undo (Ctrl+Z)">
          Undo
        </button>
        <button type="button" disabled={!history.canRedo} onClick={() => engine.redo()} title="Redo (Ctrl+Y)">
          Redo
        </button>
      </div>
    </div>
  )
}
