import { EngineProvider } from './canvas/EngineProvider'
import { MainWindow } from './components/MainWindow'
import './App.css'

const CANVAS_WIDTH = 800
const CANVAS_HEIGHT = 600

function App() {
  return (
    <EngineProvider width={CANVAS_WIDTH} height={CANVAS_HEIGHT}>
      <MainWindow />
    </EngineProvider>
  )
}

export default App
