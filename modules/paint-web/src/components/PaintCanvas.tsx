import { useEffect, useRef } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { useEngine } from '../canvas/engineContext'
import { Renderer } from '../canvas/renderer'

/**
 * Two stacked canvases: the committed image below, the tool's work in
 * progress (transparent) above. Pixels never pass through React: pointer
 * events go to the engine, and a `Renderer` draws.
 */
export function PaintCanvas() {
  const engine = useEngine()
  const imageRef = useRef<HTMLCanvasElement>(null)
  const previewRef = useRef<HTMLCanvasElement>(null)
  const activePointer = useRef<number | null>(null)
  const { width, height } = engine

  useEffect(() => {
    const image = imageRef.current?.getContext('2d')
    const preview = previewRef.current?.getContext('2d')
    if (!image || !preview) return
    const renderer = new Renderer(engine, image, preview)
    renderer.start()
    return () => renderer.stop()
  }, [engine])

  function toImage(e: { clientX: number; clientY: number }, target: Element): [number, number] {
    const rect = target.getBoundingClientRect()
    return [e.clientX - rect.left, e.clientY - rect.top]
  }

  function handlePointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (activePointer.current !== null) return
    if (e.button !== 0 && e.button !== 2) return
    e.currentTarget.setPointerCapture(e.pointerId)
    activePointer.current = e.pointerId
    engine.beginStroke(...toImage(e, e.currentTarget), e.button)
  }

  function handlePointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (activePointer.current !== e.pointerId) return
    // Coalesced events keep the full input resolution when the browser
    // batches pointer moves into one event per frame.
    const events = e.nativeEvent.getCoalescedEvents?.() ?? []
    const target = e.currentTarget
    if (events.length === 0) {
      engine.addPoint(...toImage(e, target))
    } else {
      for (const ev of events) engine.addPoint(...toImage(ev, target))
    }
  }

  function handlePointerUp(e: ReactPointerEvent<HTMLDivElement>) {
    if (activePointer.current !== e.pointerId) return
    activePointer.current = null
    engine.endStroke(...toImage(e, e.currentTarget))
  }

  function handlePointerCancel(e: ReactPointerEvent<HTMLDivElement>) {
    if (activePointer.current !== e.pointerId) return
    activePointer.current = null
    engine.cancel()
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
