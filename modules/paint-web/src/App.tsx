import { useCallback, useEffect, useState } from 'react'
import { PaintCanvas } from './components/PaintCanvas'
import { Toolbar } from './components/Toolbar'
import {
  cancel,
  redo,
  setPrimaryColor,
  setSecondaryColor,
  setThickness,
  setTool,
  Tool,
  undo,
} from './canvas/engine'
import './App.css'

const CANVAS_WIDTH = 800
const CANVAS_HEIGHT = 600

function App() {
  const [ready, setReady] = useState(false)
  const [tool, setToolState] = useState<Tool>(Tool.Dab)
  const [primary, setPrimary] = useState('#000000')
  const [secondary, setSecondary] = useState('#ffffff')
  const [thickness, setThicknessState] = useState(6)

  const handleReady = useCallback(() => setReady(true), [])

  // Push UI settings into the engine once it's ready and whenever they change.
  useEffect(() => {
    if (ready) setTool(tool)
  }, [ready, tool])
  useEffect(() => {
    if (ready) setPrimaryColor(primary)
  }, [ready, primary])
  useEffect(() => {
    if (ready) setSecondaryColor(secondary)
  }, [ready, secondary])
  useEffect(() => {
    if (ready) setThickness(thickness)
  }, [ready, thickness])

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const mod = e.ctrlKey || e.metaKey
      const key = e.key.toLowerCase()
      if (mod && key === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
      } else if (mod && key === 'y') {
        e.preventDefault()
        redo()
      } else if (e.key === 'Escape') {
        cancel()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <div className="app">
      <Toolbar
        tool={tool}
        onToolChange={setToolState}
        primary={primary}
        onPrimaryChange={setPrimary}
        secondary={secondary}
        onSecondaryChange={setSecondary}
        thickness={thickness}
        onThicknessChange={setThicknessState}
      />
      <PaintCanvas width={CANVAS_WIDTH} height={CANVAS_HEIGHT} onReady={handleReady} />
    </div>
  )
}

export default App
