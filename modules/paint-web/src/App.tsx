import { useState } from 'react'
import { PaintCanvas } from './components/PaintCanvas'
import { Toolbar } from './components/Toolbar'
import './App.css'

const CANVAS_WIDTH = 800
const CANVAS_HEIGHT = 600

function App() {
  const [color, setColor] = useState('#000000')
  const [brushSize, setBrushSize] = useState(6)

  return (
    <div className="app">
      <Toolbar
        color={color}
        onColorChange={setColor}
        brushSize={brushSize}
        onBrushSizeChange={setBrushSize}
      />
      <PaintCanvas width={CANVAS_WIDTH} height={CANVAS_HEIGHT} color={color} brushSize={brushSize} />
    </div>
  )
}

export default App
