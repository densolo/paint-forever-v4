import { useMemo, useSyncExternalStore } from 'react'
import { Engine, Shape, Tool } from '../canvas/engine'
import { Dropdown, MenuItem } from './Dropdown'

/** The gallery's shapes, in MS Paint's order, with their tooltips. */
const SHAPES: [Shape, string][] = [
  [Shape.Oval, 'Oval'],
  [Shape.Rectangle, 'Rectangle'],
  [Shape.RoundedRectangle, 'Rounded rectangle'],
  [Shape.Triangle, 'Triangle'],
  [Shape.RightTriangle, 'Right triangle'],
  [Shape.Diamond, 'Diamond'],
  [Shape.Pentagon, 'Pentagon'],
  [Shape.Hexagon, 'Hexagon'],
  [Shape.ArrowRight, 'Right arrow'],
  [Shape.ArrowLeft, 'Left arrow'],
  [Shape.ArrowUp, 'Up arrow'],
  [Shape.ArrowDown, 'Down arrow'],
  [Shape.Star4, 'Four-point star'],
  [Shape.Star5, 'Five-point star'],
  [Shape.Star6, 'Six-point star'],
  [Shape.CalloutRounded, 'Rounded rectangular callout'],
  [Shape.CalloutOval, 'Oval callout'],
  [Shape.CalloutCloud, 'Cloud callout'],
]

const ICON = 16

/** Below this window width the gallery folds into one Shapes button, as MS
 * Paint's ribbon does when the window is narrow. */
const NARROW = '(max-width: 1140px)'

function subscribeNarrow(onChange: () => void): () => void {
  const query = window.matchMedia(NARROW)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

function useNarrow(): boolean {
  return useSyncExternalStore(subscribeNarrow, () => window.matchMedia(NARROW).matches, () => false)
}

/** SVG path data for a shape icon, drawn by the core's own geometry. */
function iconPath(shape: Shape): string {
  // Half-pixel inset so the 1 px stroke stays sharp and inside the icon.
  return Engine.shapeOutline(shape, ICON - 1, ICON - 1)
    .map((path) => 'M' + path.map((p) => `${(p.x + 0.5).toFixed(2)} ${(p.y + 0.5).toFixed(2)}`).join('L') + 'Z')
    .join('')
}

interface ShapeGalleryProps {
  /** The active core tool, or null while a web-layer tool is active. */
  tool: Tool | null
  shape: Shape
  outline: boolean
  fill: boolean
  onLine: () => void
  onShape: (shape: Shape) => void
  onOutline: (on: boolean) => void
  onFill: (on: boolean) => void
}

/**
 * The Shapes group: a grid with the line and the 18 box shapes, and the
 * Outline and Fill menus next to it, as in MS Paint.
 */
export function ShapeGallery(props: ShapeGalleryProps) {
  const narrow = useNarrow()
  if (!narrow) return <ShapePanel {...props} />
  const active = props.tool === Tool.Shape || props.tool === Tool.Line
  return (
    <Dropdown
      buttonClassName="large"
      active={active}
      title="Shapes"
      menuClassName="shapes-popup"
      label={
        <>
          <svg width="20" height="20" aria-hidden className="shapes-icon">
            <rect x="1.5" y="1.5" width="11" height="9" />
            <circle cx="13" cy="13" r="5.5" />
          </svg>
          <span>Shapes</span>
        </>
      }
    >
      {(close) => (
        <ShapePanel
          {...props}
          onLine={() => (close(), props.onLine())}
          onShape={(s) => (close(), props.onShape(s))}
        />
      )}
    </Dropdown>
  )
}

/** The gallery grid with the Outline and Fill menus. */
function ShapePanel({ tool, shape, outline, fill, onLine, onShape, onOutline, onFill }: ShapeGalleryProps) {
  const paths = useMemo(() => new Map(SHAPES.map(([s]) => [s, iconPath(s)])), [])
  const shapeActive = tool === Tool.Shape

  return (
    <div className="shapes">
      <div className="shape-grid" role="radiogroup" aria-label="Shapes">
        <button type="button" className={`shape-item${tool === Tool.Line ? ' active' : ''}`} title="Line" aria-pressed={tool === Tool.Line} onClick={onLine}>
          <svg width={ICON} height={ICON} aria-hidden>
            <path d={`M1.5 ${ICON - 1.5}L${ICON - 1.5} 1.5`} />
          </svg>
        </button>
        {SHAPES.map(([s, name]) => {
          const active = shapeActive && shape === s
          return (
            <button key={s} type="button" className={`shape-item${active ? ' active' : ''}`} title={name} aria-pressed={active} onClick={() => onShape(s)}>
              <svg width={ICON} height={ICON} aria-hidden>
                <path d={paths.get(s)} />
              </svg>
            </button>
          )
        })}
      </div>
      <div className="shape-options">
        <Dropdown title={`Outline: ${outline ? 'Solid color' : 'No outline'}`} disabled={!shapeActive} label={<><OutlineIcon /> Outline</>}>
          {(close) => (
            <>
              <MenuItem checked={!outline} onClick={() => (close(), onOutline(false))}>No outline</MenuItem>
              <MenuItem checked={outline} onClick={() => (close(), onOutline(true))}>Solid color</MenuItem>
            </>
          )}
        </Dropdown>
        <Dropdown title={`Fill: ${fill ? 'Solid color' : 'No fill'}`} disabled={!shapeActive} label={<><FillIcon /> Fill</>}>
          {(close) => (
            <>
              <MenuItem checked={!fill} onClick={() => (close(), onFill(false))}>No fill</MenuItem>
              <MenuItem checked={fill} onClick={() => (close(), onFill(true))}>Solid color</MenuItem>
            </>
          )}
        </Dropdown>
      </div>
    </div>
  )
}

function OutlineIcon() {
  return (
    <svg width="14" height="14" aria-hidden className="option-icon">
      <rect x="1.5" y="1.5" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  )
}

function FillIcon() {
  return (
    <svg width="14" height="14" aria-hidden className="option-icon">
      <rect x="1.5" y="1.5" width="11" height="11" fill="currentColor" stroke="currentColor" />
    </svg>
  )
}
