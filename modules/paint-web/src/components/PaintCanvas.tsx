import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { initEngine, render, stroke } from '../canvas/engine'

interface PaintCanvasProps {
  width: number
  height: number
  color: string
  brushSize: number
}

function hexToRgb(hex: string): [number, number, number] {
  const value = parseInt(hex.slice(1), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

export function PaintCanvas({ width, height, color, brushSize }: PaintCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawingRef = useRef(false)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    initEngine(width, height).then(() => {
      if (!cancelled) setReady(true)
    })
    return () => {
      cancelled = true
    }
  }, [width, height])

  useEffect(() => {
    if (!ready) return
    const ctx = canvasRef.current?.getContext('2d')
    if (ctx) render(ctx, width, height)
  }, [ready, width, height])

  function drawAt(e: ReactPointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const x = Math.round(e.clientX - rect.left)
    const y = Math.round(e.clientY - rect.top)
    const [r, g, b] = hexToRgb(color)
    stroke(x, y, brushSize, r, g, b)

    const ctx = canvasRef.current?.getContext('2d')
    if (ctx) render(ctx, width, height)
  }

  function handlePointerDown(e: ReactPointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId)
    drawingRef.current = true
    drawAt(e)
  }

  function handlePointerMove(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return
    drawAt(e)
  }

  function handlePointerUp(e: ReactPointerEvent<HTMLCanvasElement>) {
    drawingRef.current = false
    e.currentTarget.releasePointerCapture(e.pointerId)
  }

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      style={{ touchAction: 'none', border: '1px solid #ccc', cursor: 'crosshair' }}
    />
  )
}
