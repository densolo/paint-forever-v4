import { createContext, useContext } from 'react'
import type { Engine } from './engine'

export const EngineContext = createContext<Engine | null>(null)

/** The engine of the enclosing `EngineProvider`; always ready. */
export function useEngine(): Engine {
  const engine = useContext(EngineContext)
  if (!engine) throw new Error('useEngine must be used inside <EngineProvider>')
  return engine
}
