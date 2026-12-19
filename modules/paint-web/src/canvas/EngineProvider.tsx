import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { CallLog } from './callLog'
import { Engine } from './engine'
import { EngineContext } from './engineContext'

interface EngineProviderProps {
  width: number
  height: number
  children: ReactNode
}

/**
 * Creates the engine once, renders its children only when it is ready, and
 * disposes of it on unmount. Children get it with `useEngine()`.
 *
 * In dev, a `CallLog` makes the drawing survive reloads and Rust rebuilds.
 */
export function EngineProvider({ width, height, children }: EngineProviderProps) {
  const [engine, setEngine] = useState<Engine | null>(null)

  useEffect(() => {
    // StrictMode runs this effect twice in dev: the first engine is disposed
    // as soon as it resolves, and only the second one is used.
    let cancelled = false
    let created: Engine | null = null
    const log = import.meta.env.DEV ? new CallLog() : null
    Engine.create(width, height, log).then((e) => {
      if (cancelled) {
        e.dispose()
      } else {
        created = e
        setEngine(e)
      }
    })
    return () => {
      cancelled = true
      created?.dispose()
      setEngine(null)
    }
  }, [width, height])

  if (!engine) return null
  return <EngineContext.Provider value={engine}>{children}</EngineContext.Provider>
}
