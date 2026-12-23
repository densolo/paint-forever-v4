import { ZOOM_LEVELS, zoomIn, zoomOut } from '../canvas/view/zoom'
import { Icon } from './icons'
import type { ToolInfo } from './toolInfo'

interface StatusBarProps {
  pointer: { x: number; y: number } | null
  /** Selection or shape size, or the canvas size while dragging a grip. */
  size: { w: number; h: number } | null
  width: number
  height: number
  /** The active tool's name and hint. */
  tool: ToolInfo | null
  zoom: number
  onZoom: (zoom: number) => void
}

const px = (n: number) => `${Math.round(n)}`

/** Pointer position, selection size, image size, the active tool and the zoom slider. */
export function StatusBar({ pointer, size, width, height, tool, zoom, onZoom }: StatusBarProps) {
  return (
    <footer className="status-bar">
      <span className="status-cell">
        <Icon name="pointer" />
        {pointer ? `${px(pointer.x)}, ${px(pointer.y)}px` : ''}
      </span>
      <span className="status-cell">
        <Icon name="selection" />
        {size ? `${px(size.w)} × ${px(size.h)}px` : ''}
      </span>
      <span className="status-cell">
        <Icon name="imageSize" />
        {`${width} × ${height}px`}
      </span>
      {tool && (
        <span className="status-tool">
          {tool.name}
          <span className="status-hint">: {tool.hint}</span>
        </span>
      )}
      <span className="status-zoom">
        <span>{ZOOM_LEVELS[zoom]}%</span>
        <button type="button" className="zoom-step" title="Zoom out" onClick={() => onZoom(zoomOut(zoom))}>−</button>
        <input type="range" min={0} max={ZOOM_LEVELS.length - 1} step={1} value={zoom} aria-label="Zoom" onChange={(e) => onZoom(Number(e.target.value))} />
        <button type="button" className="zoom-step" title="Zoom in" onClick={() => onZoom(zoomIn(zoom))}>+</button>
      </span>
    </footer>
  )
}
