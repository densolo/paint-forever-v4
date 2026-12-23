import { useState, type PointerEvent as ReactPointerEvent } from 'react'
import { COLOR_FORMATS, formatColor, parseColor, type ColorFormat } from '../../canvas/pixels/colorCode'
import { TRANSPARENT } from '../../canvas/pixels/codec'
import { hexToHsl, hslToHex, pickHue, type Hsl } from '../../canvas/pixels/hsl'
import { platform } from '../../platform'
import { COLOR_GRID, CUSTOM_SLOTS, PALETTE } from '../colors/palette'
import { swatchBackground } from '../ui'

interface EditColorsDialogProps {
  color: string
  customColors: string[]
  tab: ColorTab
  onTab: (tab: ColorTab) => void
  format: ColorFormat
  onFormat: (format: ColorFormat) => void
  /** A color was chosen, by a tap on a square or by OK. */
  onOk: (hex: string) => void
  onCancel: () => void
}

export type ColorTab = 'grid' | 'spectrum'

/**
 * MS Paint's Edit colors window, on every platform: the palette and the custom
 * colors, then two tabs: a big grid of colors, and a hue and saturation field
 * with a luminosity bar and the color's code to copy, type or paste. A tap on
 * any square picks it and closes the window; so does OK. A code pasted
 * anywhere in the window works too.
 * Not the system picker: it differs everywhere, and the one of Samsung's
 * browser starts its sliders at black whatever the color is.
 */
export function EditColorsDialog({ color, customColors, tab, onTab, format, onFormat, onOk, onCancel }: EditColorsDialogProps) {
  const [hsl, showHsl] = useState(() => hexToHsl(color === TRANSPARENT ? '#000000' : color))
  /** The code being typed; null while the field shows the color's own code. */
  const [typed, setTyped] = useState<string | null>(null)
  const [copied, setCopied] = useState<'Copied' | 'Failed' | null>(null)
  const hex = hslToHex(hsl)
  const code = typed ?? formatColor(hex, format)
  const invalid = typed !== null && parseColor(typed) === null

  const setHsl = (update: (current: Hsl) => Hsl) => {
    setTyped(null)
    setCopied(null)
    showHsl(update)
  }
  const type = (text: string) => {
    setTyped(text)
    setCopied(null)
    const parsed = parseColor(text)
    if (parsed) showHsl(hexToHsl(parsed))
  }
  const copy = () => {
    setTyped(null)
    platform.copyText(formatColor(hex, format)).then(
      () => setCopied('Copied'),
      () => setCopied('Failed'),
    )
  }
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
          if (!invalid) onOk(hex)
        }}
        onPaste={(e) => {
          e.stopPropagation() // the main window would paste an image behind
          if (e.target instanceof HTMLInputElement) return
          const parsed = parseColor(e.clipboardData.getData('text'))
          if (!parsed) return
          setHsl(() => hexToHsl(parsed))
          onTab('spectrum')
        }}
        onKeyDown={(e) => {
          e.stopPropagation() // the main window's shortcuts would change the picture behind
          if (e.key === 'Escape') onCancel()
        }}
      >
        <header>
          <h2>Edit colors</h2>
          <button type="button" className="transparent-color" title="Drawing with the transparent color clears the picture" aria-pressed={color === TRANSPARENT} onClick={() => onOk(TRANSPARENT)}>
            <span className="swatch" style={{ background: swatchBackground(TRANSPARENT) }} />
            Transparent
          </button>
        </header>
        <div className="palette">
          {[...PALETTE, Array.from({ length: CUSTOM_SLOTS }, (_, i) => customColors[i] ?? '')].map((row, r) => (
            <div className="palette-row" key={r}>
              {row.map((hex, i) => (
                <button key={i} type="button" className="swatch" disabled={!hex} title={hex || 'Empty'} style={{ background: hex || undefined }} onClick={() => onOk(hex)} />
              ))}
            </div>
          ))}
        </div>
        <div className="color-tabs" role="tablist">
          {(['grid', 'spectrum'] as const).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} autoFocus={tab === t} onClick={() => onTab(t)}>
              {t === 'grid' ? 'Grid' : 'Spectrum'}
            </button>
          ))}
        </div>
        <div className="color-tab" role="tabpanel">
          {tab === 'grid' ? (
            <div className="color-grid">
              {COLOR_GRID.flat().map((hex) => (
                <button key={hex} type="button" className={hex === color ? 'current' : undefined} title={hex} style={{ background: hex }} onClick={() => onOk(hex)} />
              ))}
            </div>
          ) : (
            <>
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
                <span className="old" style={{ background: swatchBackground(color) }} />
                <span className="new" style={{ background: hex }} />
                <span>New</span>
              </div>
              <div className="color-code">
                <select aria-label="Color format" value={format} onChange={(e) => (setTyped(null), setCopied(null), onFormat(e.target.value as ColorFormat))}>
                  {COLOR_FORMATS.map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
                <input
                  type="text"
                  aria-label="Color code"
                  aria-invalid={invalid}
                  title="Type or paste a color code: HEX, RGB, HSL or HSV"
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  value={code}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => type(e.target.value)}
                  onBlur={() => !invalid && setTyped(null)}
                />
                <button type="button" onClick={copy}>{copied ?? 'Copy'}</button>
              </div>
            </>
          )}
        </div>
        <div className="buttons">
          {tab === 'spectrum' && <button type="submit" disabled={invalid}>OK</button>}
          <button type="button" onClick={onCancel}>Cancel</button>
        </div>
      </form>
    </div>
  )
}
