import { useEffect, useRef } from 'react'
import { Brush, Engine } from '../../canvas/engine/engine'
import { hexToRgb, TRANSPARENT } from '../../canvas/pixels/codec'
import { Dropdown } from './Dropdown'
import { Icon } from '../icons'

const BRUSHES: [Brush, string][] = [
  [Brush.Brush, 'Brush'],
  [Brush.Calligraphy1, 'Calligraphy brush 1'],
  [Brush.Calligraphy2, 'Calligraphy brush 2'],
  [Brush.Airbrush, 'Airbrush'],
  [Brush.Oil, 'Oil brush'],
  [Brush.Crayon, 'Crayon'],
  [Brush.Marker, 'Marker'],
  [Brush.NaturalPencil, 'Natural pencil'],
  [Brush.Watercolor, 'Watercolor brush'],
]

/** Sample size in image pixels, shown 1:1. */
const SAMPLE_W = 120
const SAMPLE_H = 56

/** Color 1, or black when Color 1 can't be seen on the white tile. */
function sampleColor(primary: string): string {
  if (primary === TRANSPARENT) return '#000000'
  const [r, g, b] = hexToRgb(primary)
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
  return luminance > 0.85 ? '#000000' : primary
}

interface BrushPickerProps {
  brush: Brush
  active: boolean
  primary: string
  onPick: (brush: Brush) => void
}

/**
 * The Brushes button: opens a grid with an example stroke of every brush,
 * drawn by the core's real brushes in Color 1. Picking one selects the
 * brush tool with that style.
 */
export function BrushPicker({ brush, active, primary, onPick }: BrushPickerProps) {
  const color = sampleColor(primary)
  return (
    <Dropdown
      buttonClassName="large"
      active={active}
      menuClassName="brush-grid"
      title={`Brushes: ${BRUSHES.find(([b]) => b === brush)?.[1] ?? 'Brush'}`}
      label={
        <>
          <Icon name="brush" />
          <span>Brushes</span>
        </>
      }
    >
      {(close) =>
        BRUSHES.map(([b, name]) => (
          <button
            key={b}
            type="button"
            role="menuitemradio"
            aria-checked={b === brush}
            className={`brush-tile${b === brush ? ' checked' : ''}`}
            title={name}
            onClick={() => {
              close()
              onPick(b)
            }}
          >
            <BrushSample brush={b} color={color} />
            <span className="brush-name">{name}</span>
          </button>
        ))
      }
    </Dropdown>
  )
}

/** One sample stroke on a small canvas. */
function BrushSample({ brush, color }: { brush: Brush; color: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    ctx.putImageData(new ImageData(Engine.brushSample(brush, SAMPLE_W, SAMPLE_H, color), SAMPLE_W, SAMPLE_H), 0, 0)
  }, [brush, color])
  return <canvas ref={ref} width={SAMPLE_W} height={SAMPLE_H} className="brush-sample" />
}
