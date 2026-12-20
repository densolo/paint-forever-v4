import { Brush, Engine, Rotation, Tool, type EngineState } from '../canvas/engine'
import { ZOOM_LEVELS, zoomIn, zoomOut, DEFAULT_ZOOM } from '../canvas/zoom'
import * as commands from './commands'
import { Dropdown, MenuItem } from './Dropdown'
import { Icon } from './icons'
import { CUSTOM_SLOTS, PALETTE } from './palette'
import type { TextStyle, UiTool, ViewOptions } from './ui'

export type RibbonTab = 'home' | 'view' | 'text'

interface RibbonProps {
  engine: Engine
  state: EngineState
  uiTool: UiTool
  /** Selects a core tool or a web-layer tool (text, magnifier). */
  onTool: (tool: Tool | Exclude<UiTool, null>) => void
  tab: RibbonTab
  onTab: (tab: RibbonTab) => void
  textActive: boolean
  textStyle: TextStyle
  onTextStyle: (style: TextStyle) => void
  view: ViewOptions
  onView: (view: ViewOptions) => void
  zoom: number
  onZoom: (zoom: number) => void
  onResizeDialog: () => void
  customColors: string[]
  onCustomColor: (hex: string) => void
}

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

const LINE_SIZES = [1, 3, 5, 8]
const ERASER_SIZES = [4, 6, 8, 10]
const FONT_FAMILIES = ['Calibri, Carlito, "Segoe UI", sans-serif', 'Arial, Helvetica, sans-serif', '"Times New Roman", Times, serif', '"Courier New", monospace', '"Comic Sans MS", "Comic Neue", cursive', 'Georgia, serif', 'Verdana, sans-serif']
const FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72]

/** The MS Paint ribbon: File menu, Home and View tabs, and the Text tab while typing. */
export function Ribbon(props: RibbonProps) {
  const { engine, tab, onTab, textActive } = props
  return (
    <header className="ribbon">
      <div className="quick-access">
        <button type="button" className="icon-button" title="Save (Ctrl+S)" onClick={() => void commands.saveFile(engine)}>
          <Icon name="save" />
        </button>
        <button type="button" className="icon-button" title="Undo (Ctrl+Z)" disabled={!props.state.canUndo} onClick={() => engine.undo()}>
          <Icon name="undo" />
        </button>
        <button type="button" className="icon-button" title="Redo (Ctrl+Y)" disabled={!props.state.canRedo} onClick={() => engine.redo()}>
          <Icon name="redo" />
        </button>
        <span className="app-title">Paint Forever</span>
      </div>
      <nav className="tabs" role="tablist">
        <Dropdown label="File" title="File" className="file-menu">
          {(close) => (
            <>
              <MenuItem shortcut="Ctrl+N" onClick={() => (close(), commands.newFile(engine))}>New</MenuItem>
              <MenuItem shortcut="Ctrl+O" onClick={() => (close(), void commands.openFile(engine))}>Open…</MenuItem>
              <MenuItem shortcut="Ctrl+S" onClick={() => (close(), void commands.saveFile(engine))}>Save as PNG</MenuItem>
            </>
          )}
        </Dropdown>
        <TabButton id="home" tab={tab} onTab={onTab}>Home</TabButton>
        <TabButton id="view" tab={tab} onTab={onTab}>View</TabButton>
        {textActive && (
          <TabButton id="text" tab={tab} onTab={onTab} accent>
            Text
          </TabButton>
        )}
      </nav>
      <div className="panel">
        {tab === 'home' && <HomeTab {...props} />}
        {tab === 'view' && <ViewTab {...props} />}
        {tab === 'text' && textActive && <TextTab {...props} />}
      </div>
    </header>
  )
}

function TabButton({ id, tab, onTab, children, accent }: { id: RibbonTab; tab: RibbonTab; onTab: (t: RibbonTab) => void; children: string; accent?: boolean }) {
  return (
    <button type="button" role="tab" aria-selected={tab === id} className={`tab${tab === id ? ' active' : ''}${accent ? ' accent' : ''}`} onClick={() => onTab(id)}>
      {children}
    </button>
  )
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section className="group">
      <div className="group-body">{children}</div>
      <div className="group-label">{label}</div>
    </section>
  )
}

function ToolButton({ active, title, onClick, children, large }: { active?: boolean; title: string; onClick: () => void; children: React.ReactNode; large?: boolean }) {
  return (
    <button type="button" className={`${large ? 'ribbon-button large' : 'icon-button'}${active ? ' active' : ''}`} title={title} aria-pressed={active} onClick={onClick}>
      {children}
    </button>
  )
}

function HomeTab({ engine, state, uiTool, onTool, onResizeDialog, customColors, onCustomColor }: RibbonProps) {
  const coreTool = uiTool ? null : state.tool
  const isSelectTool = coreTool === Tool.RectSelect || coreTool === Tool.FreeSelect
  const sizes = state.tool === Tool.Brush ? Engine.brushSizes(state.brush) : state.tool === Tool.Eraser ? ERASER_SIZES : LINE_SIZES
  const currentSize = state.tool === Tool.Brush ? state.brushThickness : state.tool === Tool.Eraser ? state.eraserThickness : state.lineThickness
  const sizeEnabled = !uiTool && [Tool.Pencil, Tool.Eraser, Tool.Line, Tool.Brush].includes(state.tool)

  return (
    <>
      <Group label="Clipboard">
        <button type="button" className="ribbon-button large" title="Paste (Ctrl+V)" onClick={() => void commands.paste(engine)}>
          <Icon name="paste" />
          <span>Paste</span>
        </button>
        <div className="stack">
          <button type="button" className="ribbon-button" title="Cut (Ctrl+X)" disabled={!state.hasSelection} onClick={() => void commands.cut(engine)}>
            <Icon name="cut" /> Cut
          </button>
          <button type="button" className="ribbon-button" title="Copy (Ctrl+C)" disabled={!state.hasSelection} onClick={() => void commands.copy(engine)}>
            <Icon name="copy" /> Copy
          </button>
        </div>
      </Group>

      <Group label="Image">
        <div className="split">
          <ToolButton large active={isSelectTool} title="Select" onClick={() => onTool(coreTool === Tool.FreeSelect ? Tool.FreeSelect : Tool.RectSelect)}>
            <Icon name={coreTool === Tool.FreeSelect ? "freeSelect" : "rectSelect"} />
            <span>Select</span>
          </ToolButton>
          <Dropdown label="" title="Selection options">
            {(close) => (
              <>
                <div className="menu-heading">Selection shapes</div>
                <MenuItem checked={coreTool === Tool.RectSelect} onClick={() => (close(), onTool(Tool.RectSelect))}>Rectangular selection</MenuItem>
                <MenuItem checked={coreTool === Tool.FreeSelect} onClick={() => (close(), onTool(Tool.FreeSelect))}>Free-form selection</MenuItem>
                <div className="menu-heading">Selection options</div>
                <MenuItem shortcut="Ctrl+A" onClick={() => (close(), engine.selectAll())}>Select all</MenuItem>
                <MenuItem shortcut="Delete" disabled={!state.hasSelection} onClick={() => (close(), engine.deleteSelection())}>Delete</MenuItem>
                <MenuItem checked={state.transparent} onClick={() => (close(), engine.setTransparentSelection(!state.transparent))}>Transparent selection</MenuItem>
              </>
            )}
          </Dropdown>
        </div>
        <div className="stack">
          <button type="button" className="ribbon-button" title="Crop (Ctrl+Shift+X)" disabled={!state.hasSelection} onClick={() => engine.crop()}>
            <Icon name="crop" /> Crop
          </button>
          <button type="button" className="ribbon-button" title="Resize and skew (Ctrl+W)" onClick={onResizeDialog}>
            <Icon name="resize" /> Resize
          </button>
          <Dropdown label={<><Icon name="rotate" /> Rotate</>} title="Rotate or flip">
            {(close) => (
              <>
                <MenuItem onClick={() => (close(), engine.rotate(Rotation.Right))}>Rotate right 90°</MenuItem>
                <MenuItem onClick={() => (close(), engine.rotate(Rotation.Left))}>Rotate left 90°</MenuItem>
                <MenuItem onClick={() => (close(), engine.rotate(Rotation.Half))}>Rotate 180°</MenuItem>
                <MenuItem onClick={() => (close(), engine.rotate(Rotation.FlipVertical))}>Flip vertical</MenuItem>
                <MenuItem onClick={() => (close(), engine.rotate(Rotation.FlipHorizontal))}>Flip horizontal</MenuItem>
              </>
            )}
          </Dropdown>
        </div>
      </Group>

      <Group label="Tools">
        <div className="tool-grid">
          <ToolButton active={coreTool === Tool.Pencil} title="Pencil" onClick={() => onTool(Tool.Pencil)}><Icon name="pencil" /></ToolButton>
          <ToolButton active={coreTool === Tool.Fill} title="Fill with color" onClick={() => onTool(Tool.Fill)}><Icon name="fill" /></ToolButton>
          <ToolButton active={uiTool === 'text'} title="Text" onClick={() => onTool('text')}><Icon name="text" /></ToolButton>
          <ToolButton active={coreTool === Tool.Eraser} title="Eraser" onClick={() => onTool(Tool.Eraser)}><Icon name="eraser" /></ToolButton>
          <ToolButton active={coreTool === Tool.Picker} title="Color picker" onClick={() => onTool(Tool.Picker)}><Icon name="picker" /></ToolButton>
          <ToolButton active={uiTool === 'magnifier'} title="Magnifier" onClick={() => onTool('magnifier')}><Icon name="magnifier" /></ToolButton>
        </div>
      </Group>

      <Group label="Brushes">
        <div className="split">
          <ToolButton large active={coreTool === Tool.Brush} title={BRUSHES.find(([b]) => b === state.brush)?.[1] ?? 'Brushes'} onClick={() => onTool(Tool.Brush)}>
            <Icon name="brush" />
            <span>Brushes</span>
          </ToolButton>
          <Dropdown label="" title="Brush styles">
            {(close) => (
              <div className="brush-menu">
                {BRUSHES.map(([brush, name]) => (
                  <MenuItem key={brush} checked={state.brush === brush} onClick={() => (close(), engine.setBrush(brush))}>
                    {name}
                  </MenuItem>
                ))}
              </div>
            )}
          </Dropdown>
        </div>
      </Group>

      <Group label="Shapes">
        <div className="tool-grid">
          <ToolButton active={coreTool === Tool.Line} title="Line" onClick={() => onTool(Tool.Line)}><Icon name="line" /></ToolButton>
        </div>
      </Group>

      <Group label="Size">
        <Dropdown label={<span className="size-icon"><span style={{ height: Math.min(currentSize, 12) }} /></span>} title="Size" disabled={!sizeEnabled}>
          {(close) => (
            <div className="size-menu">
              {sizes.map((size) => (
                <button key={size} type="button" className={`size-item${size === currentSize ? ' checked' : ''}`} title={`${size} px`} onClick={() => (close(), engine.setSize(size))}>
                  <span style={{ height: Math.min(size, 20) }} />
                </button>
              ))}
            </div>
          )}
        </Dropdown>
      </Group>

      <Group label="Colors">
        <button type="button" className={`color-slot${state.slot === 1 ? ' active' : ''}`} title="Color 1 (foreground): left click" onClick={() => engine.setColorSlot(1)}>
          <span className="swatch large" style={{ background: state.primary }} />
          <span>Color 1</span>
        </button>
        <button type="button" className={`color-slot${state.slot === 2 ? ' active' : ''}`} title="Color 2 (background): right click, eraser" onClick={() => engine.setColorSlot(2)}>
          <span className="swatch" style={{ background: state.secondary }} />
          <span>Color 2</span>
        </button>
        <div className="palette">
          {[...PALETTE, Array.from({ length: CUSTOM_SLOTS }, (_, i) => customColors[i] ?? '')].map((row, r) => (
            <div className="palette-row" key={r}>
              {row.map((hex, i) => (
                <button key={i} type="button" className="swatch" disabled={!hex} title={hex || 'Empty'} style={{ background: hex || undefined }} onClick={() => engine.setActiveColor(hex)} />
              ))}
            </div>
          ))}
        </div>
        <label className="ribbon-button large edit-colors" title="Edit colors">
          <span className="rainbow" />
          <span>Edit colors</span>
          <input type="color" value={state.slot === 2 ? state.secondary : state.primary} onChange={(e) => (engine.setActiveColor(e.target.value), onCustomColor(e.target.value))} />
        </label>
      </Group>
    </>
  )
}

function ViewTab({ view, onView, zoom, onZoom }: RibbonProps) {
  const toggle = (key: keyof ViewOptions) => onView({ ...view, [key]: !view[key] })
  return (
    <>
      <Group label="Zoom">
        <button type="button" className="ribbon-button large" title="Zoom in (Ctrl+Plus)" disabled={zoom === ZOOM_LEVELS.length - 1} onClick={() => onZoom(zoomIn(zoom))}>
          <Icon name="zoomIn" />
          <span>Zoom in</span>
        </button>
        <button type="button" className="ribbon-button large" title="Zoom out (Ctrl+Minus)" disabled={zoom === 0} onClick={() => onZoom(zoomOut(zoom))}>
          <Icon name="zoomOut" />
          <span>Zoom out</span>
        </button>
        <button type="button" className="ribbon-button large" title="100 %" onClick={() => onZoom(DEFAULT_ZOOM)}>
          <span className="big-text">100</span>
          <span>100%</span>
        </button>
      </Group>
      <Group label="Show or hide">
        <div className="stack">
          <label className="check-row"><input type="checkbox" checked={view.rulers} onChange={() => toggle('rulers')} /> Rulers</label>
          <label className="check-row"><input type="checkbox" checked={view.gridlines} onChange={() => toggle('gridlines')} /> Gridlines</label>
          <label className="check-row"><input type="checkbox" checked={view.statusBar} onChange={() => toggle('statusBar')} /> Status bar</label>
        </div>
      </Group>
    </>
  )
}

function TextTab({ state, textStyle, onTextStyle }: RibbonProps) {
  const set = (changes: Partial<TextStyle>) => onTextStyle({ ...textStyle, ...changes })
  return (
    <>
      <Group label="Font">
        <div className="stack">
          <div className="row">
            <select value={textStyle.family} onChange={(e) => set({ family: e.target.value })} title="Font family">
              {FONT_FAMILIES.map((f) => (
                <option key={f} value={f}>{f.split(',')[0].replace(/"/g, '')}</option>
              ))}
            </select>
            <select value={textStyle.size} onChange={(e) => set({ size: Number(e.target.value) })} title="Font size">
              {FONT_SIZES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div className="row">
            <ToolButton active={textStyle.bold} title="Bold" onClick={() => set({ bold: !textStyle.bold })}><b>B</b></ToolButton>
            <ToolButton active={textStyle.italic} title="Italic" onClick={() => set({ italic: !textStyle.italic })}><i>I</i></ToolButton>
            <ToolButton active={textStyle.underline} title="Underline" onClick={() => set({ underline: !textStyle.underline })}><u>U</u></ToolButton>
          </div>
        </div>
      </Group>
      <Group label="Background">
        <div className="stack">
          <label className="check-row"><input type="radio" checked={textStyle.background === null} onChange={() => set({ background: null })} /> Transparent</label>
          <label className="check-row"><input type="radio" checked={textStyle.background !== null} onChange={() => set({ background: state.secondary })} /> Opaque</label>
        </div>
      </Group>
    </>
  )
}
