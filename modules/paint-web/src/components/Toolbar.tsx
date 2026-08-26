interface ToolbarProps {
  color: string
  onColorChange: (color: string) => void
  brushSize: number
  onBrushSizeChange: (size: number) => void
}

export function Toolbar({ color, onColorChange, brushSize, onBrushSizeChange }: ToolbarProps) {
  return (
    <div className="toolbar">
      <label>
        Color
        <input type="color" value={color} onChange={(e) => onColorChange(e.target.value)} />
      </label>
      <label>
        Brush size
        <input
          type="range"
          min={1}
          max={40}
          value={brushSize}
          onChange={(e) => onBrushSizeChange(Number(e.target.value))}
        />
        {brushSize}px
      </label>
    </div>
  )
}
