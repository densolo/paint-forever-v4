import { useState } from 'react'

interface ResizeDialogProps {
  /** The selection's size, or the image's without a selection. */
  width: number
  height: number
  /** Skew applies to the whole image only. */
  allowSkew: boolean
  onOk: (width: number, height: number, skewH: number, skewV: number) => void
  onCancel: () => void
}

/** MS Paint's Resize and Skew dialog: by percentage or pixels, with aspect lock. */
export function ResizeDialog({ width, height, allowSkew, onOk, onCancel }: ResizeDialogProps) {
  const [byPercent, setByPercent] = useState(true)
  const [keepRatio, setKeepRatio] = useState(true)
  const [h, setH] = useState(100)
  const [v, setV] = useState(100)
  const [skewH, setSkewH] = useState(0)
  const [skewV, setSkewV] = useState(0)

  const switchUnits = (percent: boolean) => {
    if (percent === byPercent) return
    setByPercent(percent)
    if (percent) {
      setH(Math.round((h / width) * 100))
      setV(Math.round((v / height) * 100))
    } else {
      setH(Math.round((h / 100) * width))
      setV(Math.round((v / 100) * height))
    }
  }
  const changeH = (value: number) => {
    setH(value)
    if (keepRatio) setV(byPercent ? value : Math.round((value / width) * height))
  }
  const changeV = (value: number) => {
    setV(value)
    if (keepRatio) setH(byPercent ? value : Math.round((value / height) * width))
  }
  const submit = () => {
    const w = byPercent ? Math.round((width * h) / 100) : h
    const ht = byPercent ? Math.round((height * v) / 100) : v
    onOk(Math.max(1, Math.min(w, 20000)), Math.max(1, Math.min(ht, 20000)), allowSkew ? skewH : 0, allowSkew ? skewV : 0)
  }

  return (
    <div className="dialog-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onCancel()}>
      <form
        className="dialog"
        role="dialog"
        aria-label="Resize and Skew"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
        onKeyDown={(e) => e.key === 'Escape' && onCancel()}
      >
        <h2>Resize and Skew</h2>
        <fieldset>
          <legend>Resize</legend>
          <div className="row">
            By:
            <label><input type="radio" checked={byPercent} onChange={() => switchUnits(true)} /> Percentage</label>
            <label><input type="radio" checked={!byPercent} onChange={() => switchUnits(false)} /> Pixels</label>
          </div>
          <label className="field">Horizontal: <input type="number" min={1} value={h} onChange={(e) => changeH(Number(e.target.value))} autoFocus /></label>
          <label className="field">Vertical: <input type="number" min={1} value={v} onChange={(e) => changeV(Number(e.target.value))} /></label>
          <label className="row"><input type="checkbox" checked={keepRatio} onChange={(e) => setKeepRatio(e.target.checked)} /> Maintain aspect ratio</label>
        </fieldset>
        <fieldset disabled={!allowSkew}>
          <legend>Skew (Degrees)</legend>
          <label className="field">Horizontal: <input type="number" min={-89} max={89} value={skewH} onChange={(e) => setSkewH(Number(e.target.value))} /></label>
          <label className="field">Vertical: <input type="number" min={-89} max={89} value={skewV} onChange={(e) => setSkewV(Number(e.target.value))} /></label>
        </fieldset>
        <div className="buttons">
          <button type="submit">OK</button>
          <button type="button" onClick={onCancel}>Cancel</button>
        </div>
      </form>
    </div>
  )
}
