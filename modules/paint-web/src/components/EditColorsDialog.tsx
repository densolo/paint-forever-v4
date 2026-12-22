import { useState, type PointerEvent as ReactPointerEvent } from 'react'
import { hexToHsl, hslToHex, pickHue } from '../canvas/hsl'

interface EditColorsDialogProps {
  color: string
  onOk: (hex: string) => void
  onCancel: () => void
}

/**
 * MS Paint's Edit colors window: a hue and saturation field and a luminosity
 * bar. For phones: the color picker of Samsung's browser starts its sliders at
 * black whatever the color is.
 */
export function EditColorsDialog({ color, onOk, onCancel }: EditColorsDialogProps) {
  const [hsl, setHsl] = useState(() => hexToHsl(color))
  const hex = hslToHex(hsl)
  const pure = hslToHex({ ...hsl, l: 0.5 })

  /** Calls `pick` with the finger's place in the element (0–1), on press and while dragging. */
  const drag = (pick: (x: number, y: number) => void) => {
    const at = (e: ReactPointerEvent<HTMLElement>) => {
      const rect = e.currentTarget.getBoundingClientRect()
      const part = (v: number, size: number) => Math.min(1, Math.max(0, v / size))
      pick(part(e.clientX - rect.left, rect.width), part(e.clientY - rect.top, rect.height))
    }
    return {
      onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        at(e)
      },
      onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) at(e)
      },
    }
  }

  return (
    <div className="dialog-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onCancel()}>
      <form
        className="dialog edit-colors-dialog"
        role="dialog"
        aria-label="Edit colors"
        onSubmit={(e) => {
          e.preventDefault()
          onOk(hex)
        }}
        onKeyDown={(e) => e.key === 'Escape' && onCancel()}
      >
        <h2>Edit colors</h2>
        <div className="color-pickers">
          <div className="hue-field" title="Hue and saturation" {...drag((x, y) => setHsl((c) => pickHue(c, x, 1 - y)))}>
            <span className="hue-mark" style={{ left: `${hsl.h * 100}%`, top: `${(1 - hsl.s) * 100}%` }} />
          </div>
          <div className="lum-bar" title="Brightness" style={{ background: `linear-gradient(#fff, ${pure}, #000)` }} {...drag((_, y) => setHsl((c) => ({ ...c, l: 1 - y })))}>
            <span className="lum-mark" style={{ top: `${(1 - hsl.l) * 100}%` }} />
          </div>
        </div>
        <div className="color-compare">
          <span>Old</span>
          <span className="old" style={{ background: color }} />
          <span className="new" style={{ background: hex }} />
          <span>New</span>
        </div>
        <div className="buttons">
          <button type="submit">OK</button>
          <button type="button" onClick={onCancel}>Cancel</button>
        </div>
      </form>
    </div>
  )
}
