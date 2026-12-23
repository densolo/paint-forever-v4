import { useEffect, useRef } from 'react'
import { AREA_SHIFT, rulerMarks } from '../../canvas/view/rulers'
import { zoomScale } from '../../canvas/view/zoom'

interface RulerProps {
  vertical?: boolean
  /** Length in CSS pixels. */
  length: number
  scroll: number
  zoom: number
  /** The pointer's position along the ruler, in image pixels. */
  pointer: number | null
}

export const RULER_SIZE = 18

/** One ruler, drawn on a canvas: ticks, labels on long ticks, and the pointer. */
export function Ruler({ vertical, length, scroll, zoom, pointer }: RulerProps) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const dpr = window.devicePixelRatio || 1
    const w = vertical ? RULER_SIZE : length
    const h = vertical ? length : RULER_SIZE
    canvas.width = Math.max(1, Math.round(w * dpr))
    canvas.height = Math.max(1, Math.round(h * dpr))
    const ctx = canvas.getContext('2d')!
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#8a8a8a'
    ctx.fillStyle = '#444'
    ctx.font = '9px "Segoe UI", sans-serif'
    ctx.lineWidth = 1
    ctx.beginPath()
    for (const mark of rulerMarks(length, scroll, zoom)) {
      const p = Math.round(mark.position) + 0.5
      const tick = mark.long ? RULER_SIZE : 4
      if (vertical) {
        ctx.moveTo(RULER_SIZE - tick, p)
        ctx.lineTo(RULER_SIZE, p)
      } else {
        ctx.moveTo(p, RULER_SIZE - tick)
        ctx.lineTo(p, RULER_SIZE)
      }
      if (mark.long) {
        if (vertical) {
          ctx.save()
          ctx.translate(9, p + 2)
          ctx.rotate(-Math.PI / 2)
          ctx.fillText(String(mark.number), -ctx.measureText(String(mark.number)).width - 2, 0)
          ctx.restore()
        } else {
          ctx.fillText(String(mark.number), p + 2, 9)
        }
      }
    }
    ctx.stroke()
    if (pointer !== null) {
      const p = Math.round(AREA_SHIFT + pointer * zoomScale(zoom) - scroll) + 0.5
      ctx.strokeStyle = '#d00'
      ctx.beginPath()
      if (vertical) {
        ctx.moveTo(0, p)
        ctx.lineTo(RULER_SIZE, p)
      } else {
        ctx.moveTo(p, 0)
        ctx.lineTo(p, RULER_SIZE)
      }
      ctx.stroke()
    }
  }, [vertical, length, scroll, zoom, pointer])

  return <canvas ref={ref} className={vertical ? 'ruler vertical' : 'ruler'} style={vertical ? { width: RULER_SIZE, height: length } : { width: length, height: RULER_SIZE }} />
}
