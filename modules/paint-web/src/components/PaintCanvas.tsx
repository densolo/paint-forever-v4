import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import {
  addPoint,
  beginStroke,
  cancel,
  endStroke,
  initEngine,
  startRenderLoop,
} from '../canvas/engine'

interface PaintCanvasProps {
  width: number
  height: number
  onReady?: () => void
}

/**
 * Two stacked canvases: the committed image below, the tool's work in
 * progress (transparent) above. Pixels never pass through React: pointer
 * events go to the engine, and the engine's render loop draws.
 */
export function PaintCanvas({ width, height, onReady }: PaintCanvasProps) {
  const imageRef = useRef<HTMLCanvasElement>(null)
  const previewRef = useRef<HTMLCanvasElement>(null)
  const activePointer = useRef<number | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    initEngine(width, height).then(() => {
      if (cancelled) return
      setReady(true)
      onReady?.()
    })
    return () => {
      cancelled = true
    }
  }, [width, height, onReady])

  useEffect(() => {
    if (!ready) return
    const imageCtx = imageRef.current?.getContext('2d')
    const previewCtx = previewRef.current?.getContext('2d')
    if (!imageCtx || !previewCtx) return
    return startRenderLoop(imageCtx, previewCtx)
  }, [ready])

  function toImage(e: { clientX: number; clientY: number }, target: Element): [number, number] {
    const rect = target.getBoundingClientRect()
    return [e.clientX - rect.left, e.clientY - rect.top]
  }

  function handlePointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (activePointer.current !== null) return
    if (e.button !== 0 && e.button !== 2) return
    e.currentTarget.setPointerCapture(e.pointerId)
    activePointer.current = e.pointerId
    beginStroke(...toImage(e, e.currentTarget), e.button)
  }

  function handlePointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (activePointer.current !== e.pointerId) return
    // Coalesced events keep the full input resolution when the browser
    // batches pointer moves into one event per frame.
    const events = e.nativeEvent.getCoalescedEvents?.() ?? []
    const target = e.currentTarget
    if (events.length === 0) {
      addPoint(...toImage(e, target))
    } else {
      for (const ev of events) addPoint(...toImage(ev, target))
    }
  }

  function handlePointerUp(e: ReactPointerEvent<HTMLDivElement>) {
    if (activePointer.current !== e.pointerId) return
    activePointer.current = null
    endStroke(...toImage(e, e.currentTarget))
  }

  function handlePointerCancel(e: ReactPointerEvent<HTMLDivElement>) {
    if (activePointer.current !== e.pointerId) return
    activePointer.current = null
    cancel()
  }

  const layerStyle = { position: 'absolute', inset: 0 } as const

  return (
    <div
      data-testid="canvas"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        position: 'relative',
        width,
        height,
        touchAction: 'none',
        cursor: 'crosshair',
        outline: '1px solid #ccc',
      }}
    >
      <canvas ref={imageRef} width={width} height={height} style={layerStyle} />
      <canvas ref={previewRef} width={width} height={height} style={layerStyle} />
    </div>
  )
}
