import { useState } from 'react'
import { EngineProvider } from './canvas/EngineProvider'
import { startSize } from './canvas/pictureSize'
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
