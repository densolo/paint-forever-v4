import { useState } from 'react'
import { EngineProvider } from './canvas/engine/EngineProvider'
import { startSize } from './canvas/view/pictureSize'
import { MainWindow } from './components/MainWindow'
import './App.css'

function App() {
  const [size] = useState(startSize)
  return (
    <EngineProvider width={size.width} height={size.height}>
      <MainWindow />
    </EngineProvider>
  )
}

export default App
