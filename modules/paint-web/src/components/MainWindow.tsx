import { useEffect, useState } from 'react'
import { useEngine } from '../canvas/engineContext'
import { Tool } from '../canvas/engine'
import { PaintCanvas } from './PaintCanvas'
import { Toolbar } from './Toolbar'

/**
 * The editor window: toolbar and canvas. Holds the UI settings (tool,
 * colors, size), pushes them into the engine, and handles shortcuts.
 */
export function MainWindow() {
  const engine = useEngine()
  const [tool, setTool] = useState<Tool>(Tool.Dab)
  const [primary, setPrimary] = useState('#000000')
  const [secondary, setSecondary] = useState('#ffffff')
  const [thickness, setThickness] = useState(6)

  useEffect(() => engine.setTool(tool), [engine, tool])
  useEffect(() => engine.setPrimaryColor(primary), [engine, primary])
  useEffect(() => engine.setSecondaryColor(secondary), [engine, secondary])
  useEffect(() => engine.setThickness(thickness), [engine, thickness])

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const mod = e.ctrlKey || e.metaKey
      const key = e.key.toLowerCase()
      if (mod && key === 'z') {
        e.preventDefault()
        if (e.shiftKey) engine.redo()
        else engine.undo()
      } else if (mod && key === 'y') {
        e.preventDefault()
        engine.redo()
      } else if (e.key === 'Escape') {
        engine.cancel()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [engine])

  return (
    <div className="app">
      <Toolbar
        tool={tool}
        onToolChange={setTool}
        primary={primary}
        onPrimaryChange={setPrimary}
        secondary={secondary}
        onSecondaryChange={setSecondary}
        thickness={thickness}
        onThicknessChange={setThickness}
      />
      <PaintCanvas />
    </div>
  )
}
