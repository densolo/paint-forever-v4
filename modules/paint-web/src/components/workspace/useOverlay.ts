import { useCallback, useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import type { Engine, Overlay } from '../../canvas/engine/engine'

/**
 * Calls `onChange` on the animation frames where the tool's overlay changed.
 * It renders within that frame (`flushSync`), the one in which the renderer
 * draws the pixels, so a dragged selection's frame stays on its image.
 */
function useOverlayChange(engine: Engine, onChange: () => void) {
  useEffect(() => {
    let last = engine.overlayVersion()
    let frame = 0
    const tick = () => {
      const version = engine.overlayVersion()
      if (version !== last) {
        last = version
        flushSync(onChange)
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [engine, onChange])
}

/** The active tool's overlay, refreshed on animation frames when it changes. */
export function useOverlay(engine: Engine): Overlay {
  const [overlay, setOverlay] = useState<Overlay>(() => engine.overlay())
  const update = useCallback(() => setOverlay(engine.overlay()), [engine])
  useOverlayChange(engine, update)
  return overlay
}

/** Only the overlay's size, for the status bar: moving a selection keeps it, so the window isn't rendered again. */
export function useOverlaySize(engine: Engine): Overlay['size'] {
  const [size, setSize] = useState<Overlay['size']>(() => engine.overlay().size)
  const update = useCallback(() => {
    const next = engine.overlay().size
    setSize((old) => (old?.w === next?.w && old?.h === next?.h ? old : next))
  }, [engine])
  useOverlayChange(engine, update)
  return size
}
