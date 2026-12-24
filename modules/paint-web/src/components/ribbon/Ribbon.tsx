import { Engine, Rotation, Tool, type EngineState } from '../../canvas/engine/engine'
import { ZOOM_LEVELS, zoomIn, zoomOut, DEFAULT_ZOOM } from '../../canvas/view/zoom'
import * as commands from '../commands/commands'
import { BrushPicker } from './BrushPicker'
import { ShapeGallery } from './ShapeGallery'
import { Dropdown, MenuItem } from './Dropdown'
import { Icon } from '../icons'
import { CUSTOM_SLOTS, PALETTE, QUICK_COLORS, QUICK_CUSTOM_SLOTS } from '../colors/palette'
import { HELP_URL, type TextStyle, type UiTool, type ViewOptions, swatchBackground } from '../ui'
import { platform } from '../../platform'
import { shortcut } from '../../shortcut'
import { useMaxWidth } from './useMaxWidth'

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
  onNew: () => void
  onPaste: () => void
  /** File > Restore closed picture. */
  onRestore: () => void
  /** Save, or with `saveAs` Save as… (the page's dialog, or the platform's panel). */
  onSave: (saveAs: boolean) => void
  /** Opens the Edit colors window. */
  onEditColors: () => void
  onResizeDialog: () => void
  onAbout: () => void
  onSettings: () => void
  customColors: string[]
}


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
        <img className="app-icon" src={`${import.meta.env.BASE_URL}favicon-32.png`} srcSet={`${import.meta.env.BASE_URL}favicon-32.png 1x, ${import.meta.env.BASE_URL}icon-256.png 2x`} width={18} height={18} alt="" />
        <span className="quick-divider" aria-hidden="true" />
        <button type="button" className="icon-button" title={`Save (${shortcut('Ctrl+S')})`} onClick={() => props.onSave(false)}>
          <Icon name="save" />
        </button>
        <button type="button" className="icon-button" title={`Undo (${shortcut('Ctrl+Z')})`} disabled={!props.state.canUndo} onClick={() => engine.undo()}>
          <Icon name="undo" />
        </button>
        <button type="button" className="icon-button" title={`Redo (${shortcut('Ctrl+Y')})`} disabled={!props.state.canRedo} onClick={() => engine.redo()}>
          <Icon name="redo" />
        </button>
        <span className="app-title">Paint Forever</span>
      </div>
      <nav className="tabs" role="tablist">
        {/* A platform with its own menu bar (the Mac app) has File, Help and About there, and no Settings yet. */}
        {!platform.hasMenuBar && (
        <Dropdown label="File" title="File" className="file-menu">
          {(close) => (
            <>
              <MenuItem onClick={() => (close(), props.onNew())}>New</MenuItem>
              <MenuItem onClick={() => (close(), commands.newTab())}>New tab</MenuItem>
              <MenuItem shortcut="Ctrl+O" onClick={() => (close(), void commands.openFile(engine))}>Open…</MenuItem>
              <MenuItem onClick={() => (close(), props.onRestore())}>Restore closed picture…</MenuItem>
              <MenuItem shortcut="Ctrl+S" onClick={() => (close(), props.onSave(false))}>Save</MenuItem>
              <MenuItem shortcut="Ctrl+Shift+S" onClick={() => (close(), props.onSave(true))}>Save as…</MenuItem>
            </>
          )}
        </Dropdown>
        )}
        <TabButton id="home" tab={tab} onTab={onTab}>Home</TabButton>
        <TabButton id="view" tab={tab} onTab={onTab}>View</TabButton>
        {textActive && (
          <TabButton id="text" tab={tab} onTab={onTab} accent>
            Text
          </TabButton>
        )}
        {!platform.hasMenuBar && (
          <div className="tab-tools">
            <a className="help-button" href={HELP_URL} target="_blank" rel="noopener" title="Help (F1)" aria-label="Help">?</a>
            <Dropdown label={<Icon name="settings" />} title="Settings and About" className="settings-menu">
              {(close) => (
                <>
                  <MenuItem onClick={() => (close(), props.onSettings())}>Settings</MenuItem>
                  <MenuItem onClick={() => (close(), props.onAbout())}>About Paint Forever</MenuItem>
                </>
              )}
            </Dropdown>
          </div>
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

function Group({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <section className={`group${className ? ` ${className}` : ''}`}>
      <div className="group-body">{children}</div>
      <div className="group-label">{label}</div>
    </section>
  )
}

/** Below this window width the Clipboard and Image groups fold, so the colors
 * and Edit colors stay visible (an upright iPad). With room to spare: fonts
 * outside Apple's systems are wider. */
const FOLD_WIDTH = 960
/** Up to this width, just under an iPad mini, the ribbon folds once more, for phones: one Edit button, a
 * stack of small buttons, and a short palette. narrow.css has the same width. */
const PHONE_WIDTH = 743

/** A group that folds into one large button, with its content in the popup. */
function FoldingGroup({ label, icon, active, folded, children }: { label: string; icon: React.ReactNode; active?: boolean; folded: boolean; children: React.ReactNode }) {
  if (!folded) return <Group label={label}>{children}</Group>
  return (
    <Group label={label}>
      <Dropdown buttonClassName="large" active={active} title={label} menuClassName="group-popup" label={<>{icon}<span>{label}</span></>}>
        {() => children}
      </Dropdown>
    </Group>
  )
}

function ToolButton({ active, title, onClick, children, large }: { active?: boolean; title: string; onClick: () => void; children: React.ReactNode; large?: boolean }) {
  return (
    <button type="button" className={`${large ? 'ribbon-button large' : 'icon-button'}${active ? ' active' : ''}`} title={title} aria-pressed={active} onClick={onClick}>
      {children}
    </button>
  )
}

function HomeTab({ engine, state, uiTool, onTool, onPaste, onResizeDialog, onEditColors, customColors }: RibbonProps) {
  const folded = useMaxWidth(FOLD_WIDTH)
  const phone = useMaxWidth(PHONE_WIDTH)
  const coreTool = uiTool ? null : state.tool
  const isSelectTool = coreTool === Tool.RectSelect || coreTool === Tool.FreeSelect
  const sizes = state.tool === Tool.Brush ? Engine.brushSizes(state.brush) : state.tool === Tool.Eraser ? ERASER_SIZES : LINE_SIZES
  const currentSize = state.tool === Tool.Brush ? state.brushThickness : state.tool === Tool.Eraser ? state.eraserThickness : state.lineThickness
  const sizeEnabled = !uiTool && [Tool.Pencil, Tool.Eraser, Tool.Line, Tool.Shape, Tool.Brush].includes(state.tool)

  const clipboard = (
    <>
        <button type="button" className="ribbon-button large" title={`Paste (${shortcut('Ctrl+V')})`} onClick={onPaste}>
          <Icon name="paste" />
          <span>Paste</span>
        </button>
        <div className="stack">
          <button type="button" className="ribbon-button" title={`Cut (${shortcut('Ctrl+X')})`} disabled={!state.hasSelection} onClick={() => void commands.cut(engine)}>
            <Icon name="cut" /> Cut
          </button>
          <button type="button" className="ribbon-button" title={`Copy (${shortcut('Ctrl+C')})`} disabled={!state.hasSelection} onClick={() => void commands.copy(engine)}>
            <Icon name="copy" /> Copy
          </button>
        </div>
    </>
  )
  const image = (
    <>
        {/* The whole button opens the menu, like the Brushes button. */}
        <Dropdown
          buttonClassName="large"
          active={isSelectTool}
          title="Select"
          label={
            <>
              <Icon name={coreTool === Tool.FreeSelect ? 'freeSelect' : 'rectSelect'} />
              <span>Select</span>
            </>
          }
        >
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
        <div className="stack">
          <button type="button" className="ribbon-button" title={`Crop (${shortcut('Ctrl+Shift+X')})`} disabled={!state.hasSelection} onClick={() => engine.crop()}>
            <Icon name="crop" /> Crop
          </button>
          <button type="button" className="ribbon-button" title="Resize and skew" onClick={onResizeDialog}>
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
    </>
  )
  const tools = (
    <>
        <div className="tool-grid">
          <ToolButton active={coreTool === Tool.Pencil} title="Pencil" onClick={() => onTool(Tool.Pencil)}><Icon name="pencil" /></ToolButton>
          <ToolButton active={coreTool === Tool.Fill} title="Fill with color" onClick={() => onTool(Tool.Fill)}><Icon name="fill" /></ToolButton>
          <ToolButton active={uiTool === 'text'} title="Text" onClick={() => onTool('text')}><Icon name="text" /></ToolButton>
          <ToolButton active={coreTool === Tool.Eraser} title="Eraser" onClick={() => onTool(Tool.Eraser)}><Icon name="eraser" /></ToolButton>
          <ToolButton active={coreTool === Tool.Picker} title="Color picker" onClick={() => onTool(Tool.Picker)}><Icon name="picker" /></ToolButton>
          <ToolButton active={uiTool === 'magnifier'} title="Magnifier" onClick={() => onTool('magnifier')}><Icon name="magnifier" /></ToolButton>
        </div>
    </>
  )
  const brushes = (
    <>
        <BrushPicker
          brush={state.brush}
          active={coreTool === Tool.Brush}
          primary={state.primary}
          onPick={(brush) => {
            onTool(Tool.Brush) // commits open text and leaves the magnifier, like any tool button
            engine.setBrush(brush)
          }}
        />
    </>
  )
  const shapes = (
    <>
        <ShapeGallery
          tool={coreTool}
          shape={state.shape}
          outline={state.outline}
          fill={state.fill}
          onLine={() => onTool(Tool.Line)}
          onShape={(shape) => {
            onTool(Tool.Shape) // commits open text and leaves the magnifier
            engine.setShape(shape)
          }}
          onOutline={(on) => engine.setOutline(on)}
          onFill={(on) => engine.setFill(on)}
        />
    </>
  )
  const size = (
    <>
        {/* A large button like Select and Brushes: lines of growing width, as in MS Paint. */}
        <Dropdown
          buttonClassName="large"
          title={sizeEnabled ? `Size: ${currentSize} px` : 'Size'}
          disabled={!sizeEnabled}
          label={
            <>
              <span className="size-icon" aria-hidden>
                {[1, 2, 3, 5].map((h) => (
                  <span key={h} style={{ height: h }} />
                ))}
              </span>
              <span>Size</span>
            </>
          }
        >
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
    </>
  )
  const slots = (
    <>
        <button type="button" className={`color-slot${state.slot === 1 ? ' active' : ''}`} title="Color 1 (foreground): left click" onClick={() => engine.setColorSlot(1)}>
          <span className="swatch large" style={{ background: swatchBackground(state.primary) }} />
          <span>Color 1</span>
        </button>
        <button type="button" className={`color-slot${state.slot === 2 ? ' active' : ''}`} title="Color 2 (background): right click, eraser" onClick={() => engine.setColorSlot(2)}>
          <span className="swatch" style={{ background: swatchBackground(state.secondary) }} />
          <span>Color 2</span>
        </button>
    </>
  )
  const palette = (
        <div className="palette">
          {[...PALETTE, Array.from({ length: CUSTOM_SLOTS }, (_, i) => customColors[i] ?? '')].map((row, r) => (
            <div className="palette-row" key={r}>
              {row.map((hex, i) => (
                <button key={i} type="button" className="swatch" disabled={!hex} title={hex || 'Empty'} style={{ background: hex || undefined }} onClick={() => engine.setActiveColor(hex)} />
              ))}
            </div>
          ))}
        </div>
  )
  const editColors = (
    <button type="button" className="ribbon-button large edit-colors" title="Edit colors" onClick={onEditColors}>
      <span className="rainbow" />
      <span>Edit colors</span>
    </button>
  )
  const imageIcon = <Icon name={coreTool === Tool.FreeSelect ? 'freeSelect' : 'rectSelect'} />

  // A phone: the same ribbon, folded further.
  if (phone)
    return (
      <>
        <FoldingGroup label="Edit" icon={imageIcon} active={isSelectTool} folded>
          {clipboard}
          {image}
        </FoldingGroup>
        <Group label="Tools">{tools}</Group>
        <Group label="Drawing">
          <div className="phone-stack">
            {brushes}
            {shapes}
            {size}
          </div>
        </Group>
        <Group label="Colors" className="phone-colors">
          <div className="phone-slots">{slots}</div>
          <div className="quick-colors">
            {QUICK_COLORS.map((hex) => (
              <button key={hex} type="button" className="swatch" title={hex} style={{ background: hex }} onClick={() => engine.setActiveColor(hex)} />
            ))}
            {Array.from({ length: QUICK_CUSTOM_SLOTS }, (_, i) => customColors[i] ?? '').map((hex, i) => (
              <button key={i} type="button" className="swatch custom" disabled={!hex} title={hex || 'Empty'} style={{ background: hex || undefined }} onClick={() => engine.setActiveColor(hex)} />
            ))}
            <button type="button" className="more-colors" title="More colors" onClick={onEditColors}>
              <span className="rainbow" />
            </button>
          </div>
        </Group>
      </>
    )

  return (
    <>
      <FoldingGroup label="Clipboard" icon={<Icon name="paste" />} folded={folded}>{clipboard}</FoldingGroup>
      <FoldingGroup label="Image" icon={imageIcon} active={isSelectTool} folded={folded}>{image}</FoldingGroup>
      <Group label="Tools">{tools}</Group>
      <Group label="Brushes">{brushes}</Group>
      <Group label="Shapes">{shapes}</Group>
      <Group label="Size">{size}</Group>
      <Group label="Colors">
        {slots}
        {palette}
        {editColors}
      </Group>
    </>
  )
}

function ViewTab({ view, onView, zoom, onZoom }: RibbonProps) {
  const toggle = (key: keyof ViewOptions) => onView({ ...view, [key]: !view[key] })
  return (
    <>
      <Group label="Zoom">
        <button type="button" className="ribbon-button large" title={`Zoom in (${shortcut('Ctrl+Plus')})`} disabled={zoom === ZOOM_LEVELS.length - 1} onClick={() => onZoom(zoomIn(zoom))}>
          <Icon name="zoomIn" />
          <span>Zoom in</span>
        </button>
        <button type="button" className="ribbon-button large" title={`Zoom out (${shortcut('Ctrl+Minus')})`} disabled={zoom === 0} onClick={() => onZoom(zoomOut(zoom))}>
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
