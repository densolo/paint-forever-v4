import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { installAgentApi } from '../../agent/agentApi'
import { CallLog } from './callLog'
import { Engine } from './engine'
import { EngineContext } from './engineContext'
import { Autosaver } from '../persistence/autosaver'
import { openPersistence } from '../persistence/session'

interface EngineProviderProps {
  width: number
  height: number
  children: ReactNode
}

/**
 * Creates the engine once, renders its children only when it is ready, and
 * disposes of it on unmount. Children get it with `useEngine()`.
 *
 * The engine starts from this tab's saved snapshot plus the call-log tail,
 * and an `Autosaver` keeps the snapshot current, so the drawing and its undo
 * history survive reloads (and Rust rebuilds in dev).
 */
export function EngineProvider({ width, height, children }: EngineProviderProps) {
  const [engine, setEngine] = useState<Engine | null>(null)

  useEffect(() => {
    // StrictMode runs this effect twice in dev: the first engine is disposed
    // as soon as it resolves, and only the second one is used.
    let cancelled = false
    let created: Engine | null = null
    let autosaver: Autosaver | null = null
    let removeAgentApi: (() => void) | null = null
    const log = new CallLog()

    void (async () => {
      const persistence = await openPersistence()
      const e = await Engine.create(width, height, { log, snapshot: persistence?.snapshot })
      if (cancelled) {
        e.dispose()
        return
      }
      created = e
      if (persistence) {
        autosaver = new Autosaver(e, persistence.store, persistence.tabId, log, { fullSave: !e.restored })
        autosaver.start()
        persistence.autosaver = autosaver
      }
      // window.paintForever, for AI agents and scripts (docs: public/api.md).
      removeAgentApi = installAgentApi(e)
      setEngine(e)
    })()

    return () => {
      cancelled = true
      removeAgentApi?.()
      autosaver?.stop()
      created?.dispose()
      setEngine(null)
    }
  }, [width, height])

  if (!engine) return <Loading />
  return <EngineContext.Provider value={engine}>{children}</EngineContext.Provider>
}

/** The same placeholder index.html shows before the scripts run (styled there). */
function Loading() {
  return (
    <div className="loading" role="status">
      <img src={`${import.meta.env.BASE_URL}icon-256.png`} width={64} height={64} alt="" />
      <span className="spinner" aria-hidden="true" />
      <span>Loading Paint Forever…</span>
    </div>
  )
}
