import { useEffect, useState } from 'react'
import type { Engine, Overlay } from '../../canvas/engine/engine'

/** The active tool's overlay, refreshed on animation frames when it changes. */
export function useOverlay(engine: Engine): Overlay {
  const [overlay, setOverlay] = useState<Overlay>(() => engine.overlay())
  useEffect(() => {
    let last = engine.overlayVersion()
    let frame = 0
    const tick = () => {
      const version = engine.overlayVersion()
      if (version !== last) {
        last = version
        setOverlay(engine.overlay())
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [engine])
  return overlay
}
