import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import { Brush, Tool, type Engine, type EngineState } from '../../canvas/engine/engine'
import { PointerFilter } from '../../canvas/view/pointerFilter'
import { Renderer } from '../../canvas/engine/renderer'
import { AREA_SHIFT } from '../../canvas/view/rulers'
import { LINE_HEIGHT, type TextStyle } from '../../canvas/pixels/textRaster'
import { isPhone } from '../../canvas/view/pictureSize'
import { gridStep, pinchZoom, scrollToKeep, zoomIn, zoomOut, zoomScale, WheelZoom } from '../../canvas/view/zoom'
import { Ruler, RULER_SIZE } from './Ruler'
import { resizeCursor } from '../../canvas/view/resizeCursor'
import { textBoxFor, type TextBox, type UiTool, type ViewOptions } from '../ui'
import { useOverlay } from './useOverlay'

interface WorkspaceProps {
  engine: Engine
  state: EngineState
  /** The scrolling element, for the window to know which part of the picture shows. */
  scrollerRef: RefObject<HTMLDivElement | null>
  uiTool: UiTool
  zoom: number
  /** Changes the zoom; `anchor` is an image point to keep under the pointer. */
  onZoom: (zoom: number, anchor?: { x: number; y: number; vx: number; vy: number }) => void
  view: ViewOptions
  text: TextBox | null
  onText: (text: TextBox | null) => void
  onCommitText: () => void
  textStyle: TextStyle
  onPointer: (p: { x: number; y: number } | null) => void
  /** The canvas size while a grip is dragged (for the status bar). */
  onGripSize: (size: { w: number; h: number } | null) => void
}

type Grip = 'right' | 'bottom' | 'corner'

const AIRBRUSH_TICK_MS = 30
const GRIP_SIZE = 5
/** How far beside a selection grip a press still takes it (the core's `GRIP_SLACK`). */
const GRIP_SLACK = 3
/** How far outside its frame a press still moves the selection (the core's `BORDER_SLACK`). */
const BORDER_SLACK = 4
/** The pointer over each selection grip, in the order `SelectionFrame` draws them. */
const GRIP_CURSORS = ['nwse-resize', 'ns-resize', 'nesw-resize', 'ew-resize', 'ew-resize', 'nesw-resize', 'ns-resize', 'nwse-resize']
/** A finger draws only after this long or this far (screen pixels): a second
 * finger landing before that zooms, and nothing was drawn. */
const TOUCH_WAIT_MS = 80
const TOUCH_WAIT_PX = 4
/** A second finger still turns a stroke this young and this short into a pinch. */
const PINCH_MS = 1000
const PINCH_PX = 24

/**
 * The scrollable work area: the two stacked canvases at the zoom scale, the
 * tool overlay (selection frame, grips, free-form outline), the canvas
 * resize grips, the text box, and the rulers.
 *
 * Pointer events become engine gestures in image coordinates. The text tool
 * and the magnifier are handled here, since the core has no such tools.
 */
export function Workspace(props: WorkspaceProps) {
  const { engine, state, scrollerRef, uiTool, zoom, onZoom, view, text, onText, onCommitText, textStyle, onPointer, onGripSize } = props
  const scale = zoomScale(zoom)
  const imageRef = useRef<HTMLCanvasElement>(null)
  const previewRef = useRef<HTMLCanvasElement>(null)
  const pageRef = useRef<HTMLDivElement>(null)
  const anchorRef = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null)
  const overlay = useOverlay(engine)
  const [scroll, setScroll] = useState({ left: 0, top: 0 })
  const [viewport, setViewport] = useState({ w: 800, h: 600 })
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null)
  // The dragged selection's pointer (move or resize): the canvas captures the drag, so its own would show.
  const [gripCursor, setGripCursor] = useState<string | null>(null)
  const [gripDrag, setGripDrag] = useState<{ w: number; h: number } | null>(null)
  const [textDrag, setTextDrag] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null)
  // One drawing pointer at a time, with Pencil palm rejection (touch screens).
  const [pointers] = useState(() => new PointerFilter())

  // The renderer draws the engine's layers on every changed frame.
  useEffect(() => {
    const image = imageRef.current?.getContext('2d')
    const preview = previewRef.current?.getContext('2d')
    if (!image || !preview) return
    const renderer = new Renderer(engine, image, preview)
    renderer.start()
    return () => renderer.stop()
  }, [engine])

  // Selection grips keep their screen size at any zoom.
  useEffect(() => {
    engine.setScreenScale(1 / scale)
  }, [engine, scale])

  // After a zoom change, keep the anchor point under the pointer.
  useLayoutEffect(() => {
    const anchor = anchorRef.current
    const scroller = scrollerRef.current
    if (!anchor || !scroller) return
    anchorRef.current = null
    const { left, top } = scrollToKeep(anchor.x, anchor.y, anchor.vx, anchor.vy, scale, AREA_SHIFT)
    scroller.scrollLeft = left
    scroller.scrollTop = top
  }, [scale, scrollerRef])

  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller) return
    const observer = new ResizeObserver(() => setViewport({ w: scroller.clientWidth, h: scroller.clientHeight }))
    observer.observe(scroller)
    return () => observer.disconnect()
  }, [view.rulers, scrollerRef])

  const toImage = (e: { clientX: number; clientY: number }) => {
    const rect = pageRef.current!.getBoundingClientRect()
    return { x: (e.clientX - rect.left) / scale, y: (e.clientY - rect.top) / scale }
  }

  // Ctrl/⌘ + wheel and trackpad pinch, summed into whole zoom steps.
  const wheelZoom = useRef(new WheelZoom())
  const zoomAt = (next: number, e: { clientX: number; clientY: number }) => {
    const p = toImage(e)
    const rect = scrollerRef.current!.getBoundingClientRect()
    anchorRef.current = { x: p.x, y: p.y, vx: e.clientX - rect.left, vy: e.clientY - rect.top }
    onZoom(next, anchorRef.current)
  }

  // --- Drawing gestures -------------------------------------------------------

  const airbrush = useRef<ReturnType<typeof setInterval> | null>(null)
  const stopAirbrush = () => {
    if (airbrush.current) clearInterval(airbrush.current)
    airbrush.current = null
  }
  useEffect(() => stopAirbrush, [])

  // The last image point of the gesture, to end it when its pointer-up is lost.
  const lastPoint = useRef<{ x: number; y: number } | null>(null)
  /** Ends the stroke in progress, committing it as a pointer-up would. */
  const finishGesture = (p = lastPoint.current) => {
    stopAirbrush()
    setGripCursor(null)
    if (engine.inGesture() && p) engine.endStroke(p.x, p.y)
    lastPoint.current = null
  }

  // Where and when the current gesture went down; `adjusting` when it grabbed
  // something editable (a selection, a shape, a line).
  const press = useRef<{ clientX: number; clientY: number; time: number; x: number; y: number; adjusting: boolean } | null>(null)
  // A finger's stroke that waits for a possible second finger.
  const waiting = useRef<{ start: () => void; timer: ReturnType<typeof setTimeout> } | null>(null)
  const dropWaiting = () => {
    if (waiting.current) clearTimeout(waiting.current.timer)
    waiting.current = null
  }
  const startWaiting = () => {
    const start = waiting.current?.start
    dropWaiting()
    start?.()
  }
  useEffect(() => dropWaiting, [])

  /** Undoes the gesture in progress: it was a pinch or a palm, not a stroke. */
  const abandonGesture = () => {
    dropWaiting()
    stopAirbrush()
    setGripCursor(null)
    setTextDrag(null)
    lastPoint.current = null
    if (!engine.inGesture()) return
    // Cancelling would drop the pixels of a selection being dragged; ending
    // where the drag began puts it back.
    if (press.current?.adjusting) engine.endStroke(press.current.x, press.current.y)
    else engine.cancel()
  }

  // --- Two fingers: move and zoom the view -------------------------------------

  /** Every finger down on the work area, in client coordinates. */
  const touches = useRef(new Map<number, { x: number; y: number }>())
  const viewStart = useRef<{ zoom: number; spread: number; x: number; y: number } | null>(null)

  /** The middle of the fingers moving the view, and the distance between them. */
  const viewFingers = () => {
    const points = pointers.viewing.map((id) => touches.current.get(id)).filter((p) => p !== undefined)
    if (points.length === 0) return null
    const [a, b = a] = points
    return { clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2, spread: Math.hypot(a.x - b.x, a.y - b.y) }
  }

  /** Starts over from where the fingers are now (one landed or lifted). */
  const beginView = () => {
    const f = viewFingers()
    viewStart.current = f && { zoom, spread: f.spread, ...toImage(f) }
  }

  const moveView = () => {
    const f = viewFingers()
    const start = viewStart.current
    const scroller = scrollerRef.current
    if (!f || !start || !scroller) return
    const rect = scroller.getBoundingClientRect()
    const anchor = { x: start.x, y: start.y, vx: f.clientX - rect.left, vy: f.clientY - rect.top }
    const next = start.spread > 0 ? pinchZoom(start.zoom, zoom, f.spread / start.spread) : zoom
    if (next !== zoom) {
      anchorRef.current = anchor
      onZoom(next, anchor)
      return
    }
    const { left, top } = scrollToKeep(anchor.x, anchor.y, anchor.vx, anchor.vy, scale, AREA_SHIFT)
    scroller.scrollLeft = left
    scroller.scrollTop = top
  }

  /** Whether the last press was on the gray area, not on the canvas or a canvas grip. */
  const pressedBeside = useRef(false)
  const isBeside = (target: EventTarget) => !pageRef.current?.contains(target as Node) && !(target as Element).closest('.canvas-grip')

  // A click beside the canvas ends the selection, like one beside it on the
  // canvas: a picture that fills the canvas leaves no other place to click.
  const onAreaClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (!pressedBeside.current || !isBeside(e.target) || engine.inGesture() || !engine.overlay().grips) return
    const p = toImage(e)
    engine.beginStroke(p.x, p.y, 0)
    engine.endStroke(p.x, p.y)
  }

  const trackTouch = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }

  // Fingers beside the canvas; those on it arrive through `onPointerDown`.
  const onAreaPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'touch' || pageRef.current?.contains(e.target as Node)) return
    if (pointers.down(e, { outside: true, canPinch: canPinch(e) }) !== 'view') return
    e.currentTarget.setPointerCapture(e.pointerId)
    abandonGesture()
    beginView()
  }

  const onAreaPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (pointers.viewing.includes(e.pointerId)) moveView()
  }

  const onAreaPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    touches.current.delete(e.pointerId)
    if (!pointers.viewing.includes(e.pointerId)) return
    pointers.release(e)
    beginView()
  }

  /** Whether the finger that went down first has barely begun its stroke. */
  const canPinch = (e: { timeStamp: number }) => {
    const p = press.current
    if (!p || e.timeStamp - p.time > PINCH_MS) return false
    const id = [...touches.current.keys()].find((k) => pointers.owns({ pointerId: k, pointerType: 'touch' }))
    const now = id === undefined ? undefined : touches.current.get(id)
    return now !== undefined && Math.hypot(now.x - p.clientX, now.y - p.clientY) < PINCH_PX
  }

  // --- The canvas ----------------------------------------------------------------

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.button !== 2) return
    e.preventDefault()
    const decision = pointers.down(e, { canPinch: canPinch(e) })
    if (decision === 'ignore') return
    if (decision === 'view') {
      e.currentTarget.setPointerCapture(e.pointerId)
      abandonGesture()
      beginView()
      return
    }
    // A stroke still running here lost its pointer-up (capture lost, button
    // released outside the window): commit it rather than let the new
    // stroke drop it.
    if (decision === 'start' && engine.inGesture()) finishGesture()
    if (decision === 'replace') {
      // A finger (most likely the palm) was drawing when the Pencil landed.
      abandonGesture()
    }
    // Captured from the start, so the owning pointer's up always arrives here.
    e.currentTarget.setPointerCapture(e.pointerId)
    setGripCursor((e.target as Element).closest<SVGElement>('.grip-area')?.style.cursor ?? null)
    const p = toImage(e)
    press.current = { clientX: e.clientX, clientY: e.clientY, time: e.timeStamp, ...p, adjusting: false }
    // The text tool acts on release, so it needs no wait.
    if (e.pointerType === 'touch' && uiTool !== 'text') {
      dropWaiting()
      waiting.current = { start: () => startStroke(e, p), timer: setTimeout(startWaiting, TOUCH_WAIT_MS) }
      return
    }
    startStroke(e, p)
  }

  const startStroke = (e: ReactPointerEvent<HTMLDivElement>, p: { x: number; y: number }) => {
    if (uiTool === 'magnifier') {
      zoomAt(e.button === 2 ? zoomOut(zoom) : zoomIn(zoom), e)
      return
    }
    if (uiTool === 'text') {
      // As in MS Paint, a click outside an open box only commits it.
      if (text) {
        onCommitText()
        return
      }
      setTextDrag({ x0: p.x, y0: p.y, x1: p.x, y1: p.y })
      return
    }
    // Shift squares shapes and snaps lines; it travels with the pointer
    // events (the engine logs only changes).
    engine.setShift(e.shiftKey)
    engine.beginStroke(p.x, p.y, e.button)
    lastPoint.current = p
    const grabbed = engine.overlay()
    if (press.current) press.current.adjusting = grabbed.grips || grabbed.handles.length > 0
    if (state.tool === Tool.Brush && state.brush === Brush.Airbrush) {
      stopAirbrush()
      airbrush.current = setInterval(() => engine.tick(), AIRBRUSH_TICK_MS)
    }
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (pointers.busy && !pointers.owns(e)) return
    const p = toImage(e)
    const shown = { x: Math.floor(p.x), y: Math.floor(p.y) }
    const inside = shown.x >= 0 && shown.y >= 0 && shown.x < state.width && shown.y < state.height
    setPointer(inside ? shown : null)
    onPointer(inside ? shown : null)
    if (textDrag) {
      setTextDrag({ ...textDrag, x1: p.x, y1: p.y })
      return
    }
    if (waiting.current && press.current) {
      if (Math.hypot(e.clientX - press.current.clientX, e.clientY - press.current.clientY) < TOUCH_WAIT_PX) return
      startWaiting()
    }
    if (!engine.inGesture()) return
    // The pointer-up never reached us: no pointer owns the gesture any more,
    // or the mouse moves with no button held. End the stroke where it was.
    if (!pointers.busy || (e.pointerType === 'mouse' && e.buttons === 0)) {
      if (pointers.owns(e)) pointers.release(e)
      finishGesture()
      return
    }
    engine.setShift(e.shiftKey)
    // Coalesced events keep fast strokes smooth. Dragging a selection or a
    // shape only needs the latest: every point redraws all its pixels.
    const events = press.current?.adjusting ? [] : (e.nativeEvent.getCoalescedEvents?.() ?? [])
    for (const ev of events.length > 0 ? events : [e.nativeEvent]) {
      const q = toImage(ev)
      engine.addPoint(q.x, q.y)
      lastPoint.current = q
    }
  }

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.owns(e)) return
    pointers.release(e)
    startWaiting() // a quick tap
    const p = toImage(e)
    if (textDrag) {
      const box = textBoxFor(textDrag.x0, textDrag.y0, p.x, p.y, state.width, state.height)
      setTextDrag(null)
      onText({ ...box, text: '' })
      return
    }
    engine.setShift(e.shiftKey)
    finishGesture(p)
  }

  // Normally after the pointer-up, which already released the pointer. When
  // capture is lost first (window lost focus, button released elsewhere),
  // the up would be ignored and the stroke would keep following the mouse.
  const onLostPointerCapture = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.owns(e)) return
    pointers.release(e)
    dropWaiting()
    setTextDrag(null)
    finishGesture()
  }

  // The system took the pointer over. A finger's stroke may have been the
  // start of a gesture, so it goes; a stylus or mouse stroke is kept as far
  // as it got (iPadOS cancels quick Apple Pencil strokes it takes for its own
  // gestures, and dropping them lost whole strokes).
  const onPointerCancel = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.owns(e)) return
    pointers.release(e)
    if (e.pointerType === 'touch') {
      abandonGesture()
      return
    }
    dropWaiting()
    setTextDrag(null)
    finishGesture()
  }

  // iPadOS reads Apple Pencil strokes for Scribble and its own gestures, and
  // cancels the ones it takes. Refusing the default of the stylus's touch
  // events keeps every stroke ours; fingers keep theirs (the text box).
  useEffect(() => {
    const page = pageRef.current
    if (!page) return
    const keepStylus = (e: TouchEvent) => {
      if ([...e.changedTouches].some((t) => (t as Touch & { touchType?: string }).touchType === 'stylus')) e.preventDefault()
    }
    page.addEventListener('touchstart', keepStylus, { passive: false })
    page.addEventListener('touchmove', keepStylus, { passive: false })
    return () => {
      page.removeEventListener('touchstart', keepStylus)
      page.removeEventListener('touchmove', keepStylus)
    }
  }, [])

  // --- Canvas grips (resize the canvas) --------------------------------------

  const startGrip = (grip: Grip) => (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.stopPropagation()
    e.preventDefault()
    onCommitText()
    const target = e.currentTarget
    target.setPointerCapture(e.pointerId)
    const sizeAt = (ev: PointerEvent) => {
      const p = toImage(ev)
      return {
        w: grip === 'bottom' ? state.width : Math.max(1, Math.round(p.x)),
        h: grip === 'right' ? state.height : Math.max(1, Math.round(p.y)),
      }
    }
    let last: { w: number; h: number } | null = null
    const listeners = new AbortController()
    const finish = (size: { w: number; h: number } | null) => {
      listeners.abort()
      setGripDrag(null)
      onGripSize(null)
      if (size && (size.w !== state.width || size.h !== state.height)) engine.setCanvasSize(size.w, size.h)
    }
    const move = (ev: PointerEvent) => {
      // The release never reached us: the mouse is back with no button held.
      if (ev.pointerType === 'mouse' && ev.buttons === 0) return finish(last)
      last = sizeAt(ev)
      setGripDrag(last)
      onGripSize(last)
    }
    const { signal } = listeners
    target.addEventListener('pointermove', move, { signal })
    target.addEventListener('pointerup', (ev: PointerEvent) => finish(sizeAt(ev)), { signal })
    target.addEventListener('pointercancel', () => finish(null), { signal })
    // Lost before the release (another window, the screenshot tool): resize as
    // far as the drag got, as a stroke is kept.
    target.addEventListener('lostpointercapture', () => finish(last), { signal })
  }

  // --- Rendering ---------------------------------------------------------------

  const w = state.width * scale
  const h = state.height * scale
  const cursor = gripCursor ? gripCursor : uiTool === 'magnifier' ? 'zoom-in' : uiTool === 'text' ? 'text' : state.tool === Tool.None ? 'default' : 'crosshair'
  const textPreview = textDrag ? textBoxFor(textDrag.x0, textDrag.y0, textDrag.x1, textDrag.y1, state.width, state.height) : null

  return (
    <div className={`workspace${view.rulers ? ' with-rulers' : ''}`}>
      {view.rulers && (
        <>
          <div className="ruler-corner" style={{ width: RULER_SIZE, height: RULER_SIZE }} />
          <Ruler length={viewport.w} scroll={scroll.left} zoom={zoom} pointer={pointer?.x ?? null} />
          <Ruler vertical length={viewport.h} scroll={scroll.top} zoom={zoom} pointer={pointer?.y ?? null} />
        </>
      )}
      <div
        className="scroller"
        ref={scrollerRef}
        onPointerDownCapture={(e) => {
          pressedBeside.current = isBeside(e.target)
          trackTouch(e)
        }}
        onClick={onAreaClick}
        onPointerMoveCapture={trackTouch}
        onPointerDown={onAreaPointerDown}
        onPointerMove={onAreaPointerMove}
        onPointerUp={onAreaPointerEnd}
        onPointerCancel={onAreaPointerEnd}
        onScroll={(e) => setScroll({ left: e.currentTarget.scrollLeft, top: e.currentTarget.scrollTop })}
        onWheel={(e) => {
          if (!(e.ctrlKey || e.metaKey)) return
          e.preventDefault()
          const dir = wheelZoom.current.step(e.deltaY, e.deltaMode, e.timeStamp)
          if (dir) zoomAt(dir > 0 ? zoomIn(zoom) : zoomOut(zoom), e)
        }}
      >
        <div className="page-area" style={{ width: w + AREA_SHIFT * 2 + 40, height: h + AREA_SHIFT * 2 + 40 }}>
          <div
            className={scale < 1 ? 'page reduced' : 'page'}
            ref={pageRef}
            style={{ left: AREA_SHIFT, top: AREA_SHIFT, width: w, height: h, cursor }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
            onLostPointerCapture={onLostPointerCapture}
            onPointerLeave={() => {
              setPointer(null)
              onPointer(null)
            }}
            onContextMenu={(e) => e.preventDefault()}
          >
            <canvas ref={imageRef} className="layer" width={state.width} height={state.height} style={{ width: w, height: h }} />
            <canvas ref={previewRef} className="layer" width={state.width} height={state.height} style={{ width: w, height: h }} />
            <svg className="overlay" width={w} height={h}>
              {view.gridlines && <Gridlines scale={scale} />}
              {overlay.outline.length > 1 && (
                <polyline className="outline" points={overlay.outline.map((p) => `${p.x * scale},${p.y * scale}`).join(' ')} />
              )}
              {overlay.frame && <SelectionFrame frame={overlay.frame} grips={overlay.grips} scale={scale} />}
              {overlay.handles.length === 2 && <LineHandles ends={overlay.handles} thickness={state.lineThickness} scale={scale} />}
              {textPreview && <rect className="frame" x={textPreview.x * scale + 0.5} y={textPreview.y * scale + 0.5} width={textPreview.w * scale} height={textPreview.h * scale} />}
            </svg>
            {text && (
              <TextEditor
                box={text}
                scale={scale}
                style={textStyle}
                // Also as tall as the text area's own wrapping needs, so nothing scrolls out of view.
                onChange={(value, scrollHeight) =>
                  onText({ ...text, text: value, h: Math.max(text.h, Math.min(Math.ceil(scrollHeight / scale), state.height - text.y)) })
                }
              />
            )}
          </div>
          {/* As in MS Paint, not with a selection: its own grips can be in the same places. */}
          {!text && !overlay.grips && !engine.inGesture() && (
            <>
              <div className="canvas-grip right" style={{ left: AREA_SHIFT + w, top: AREA_SHIFT + h / 2 - GRIP_SIZE / 2 }} onPointerDown={startGrip('right')} />
              <div className="canvas-grip bottom" style={{ left: AREA_SHIFT + w / 2 - GRIP_SIZE / 2, top: AREA_SHIFT + h }} onPointerDown={startGrip('bottom')} />
              <div className="canvas-grip corner" style={{ left: AREA_SHIFT + w, top: AREA_SHIFT + h }} onPointerDown={startGrip('corner')} />
            </>
          )}
          {gripDrag && <div className="grip-outline" style={{ left: AREA_SHIFT, top: AREA_SHIFT, width: gripDrag.w * scale, height: gripDrag.h * scale }} />}
        </div>
      </div>
    </div>
  )
}

/** Hairlines (one device pixel) on pixel borders, gray so they show on light and dark; lighter around single pixels. */
function Gridlines({ scale }: { scale: number }) {
  const step = gridStep(scale, isPhone())
  const line = 1 / Math.max(1, window.devicePixelRatio)
  const size = step * scale
  return (
    <>
      <defs>
        <pattern id="grid" width={size} height={size} patternUnits="userSpaceOnUse">
          <path d={`M ${size - line / 2} 0 V ${size} M 0 ${size - line / 2} H ${size}`} fill="none" stroke={`rgba(128, 128, 128, ${step === 1 ? 0.22 : 0.35})`} strokeWidth={line} />
        </pattern>
      </defs>
      <rect className="gridlines" width="100%" height="100%" fill="url(#grid)" />
    </>
  )
}

/** The dashed selection frame and its eight resize grips. */
function SelectionFrame({ frame, grips, scale }: { frame: { x: number; y: number; w: number; h: number }; grips: boolean; scale: number }) {
  const x = Math.round(frame.x * scale) + 0.5
  const y = Math.round(frame.y * scale) + 0.5
  const w = Math.round(frame.w * scale)
  const h = Math.round(frame.h * scale)
  const g = GRIP_SIZE
  const spots = grips
    ? [
        [x - g, y - g], [x + w / 2 - g / 2, y - g], [x + w, y - g],
        [x - g, y + h / 2 - g / 2], [x + w, y + h / 2 - g / 2],
        [x - g, y + h], [x + w / 2 - g / 2, y + h], [x + w, y + h],
      ]
    : []
  return (
    <g>
      <rect className="frame" x={x} y={y} width={w} height={h} />
      {grips && <rect className="grip-area" style={{ cursor: 'move' }} x={x - BORDER_SLACK} y={y - BORDER_SLACK} width={w + 2 * BORDER_SLACK} height={h + 2 * BORDER_SLACK} />}
      {spots.map(([gx, gy], i) => (
        <g key={i}>
          <rect className="grip" x={gx} y={gy} width={g} height={g} />
          <rect className="grip-area" style={{ cursor: GRIP_CURSORS[i] }} x={gx - GRIP_SLACK} y={gy - GRIP_SLACK} width={g + 2 * GRIP_SLACK} height={g + 2 * GRIP_SLACK} />
        </g>
      ))}
    </g>
  )
}

/** An editable line's grips, one at each end, with the pointers for dragging them and the line. */
function LineHandles({ ends, thickness, scale }: { ends: { x: number; y: number }[]; thickness: number; scale: number }) {
  const [a, b] = ends.map((p) => ({ x: p.x * scale, y: p.y * scale }))
  const cursor = resizeCursor(b.x - a.x, b.y - a.y)
  const area = GRIP_SIZE + 2 * GRIP_SLACK
  return (
    <g>
      {/* As far from the line as the core takes a press (`LINE_SLACK`). */}
      <line className="line-area grip-area" style={{ cursor: 'move' }} x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeWidth={thickness * scale + 2 * GRIP_SLACK} />
      {[a, b].map((p, i) => (
        <g key={i}>
          {/* Centered on the point, the size of a frame grip. */}
          <rect className="grip" x={Math.round(p.x - GRIP_SIZE / 2) + 0.5} y={Math.round(p.y - GRIP_SIZE / 2) + 0.5} width={GRIP_SIZE} height={GRIP_SIZE} />
          <rect className="grip-area" style={{ cursor }} x={p.x - area / 2} y={p.y - area / 2} width={area} height={area} />
        </g>
      ))}
    </g>
  )
}

/** The text box: a borderless textarea styled like the text it will stamp. */
function TextEditor({ box, scale, style, onChange }: { box: TextBox; scale: number; style: TextStyle; onChange: (text: string, scrollHeight: number) => void }) {
  return (
    <textarea
      className="text-editor"
      autoFocus
      spellCheck={false}
      value={box.text}
      onChange={(e) => onChange(e.target.value, e.target.scrollHeight)}
      onPointerDown={(e) => e.stopPropagation()}
      style={{
        left: box.x * scale,
        top: box.y * scale,
        width: box.w * scale,
        height: box.h * scale,
        fontFamily: style.family,
        fontSize: style.size * scale,
        fontWeight: style.bold ? 'bold' : 'normal',
        fontStyle: style.italic ? 'italic' : 'normal',
        lineHeight: LINE_HEIGHT,
        color: style.color,
        background: style.background ?? 'transparent',
        textDecoration: style.underline ? 'underline' : 'none',
        padding: 2 * scale,
      }}
    />
  )
}
