import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useEngine } from '../canvas/engine/engineContext'
import { Tool } from '../canvas/engine/engine'
import { canvasMeasure, renderText } from '../canvas/pixels/textRaster'
import { AREA_SHIFT } from '../canvas/view/rulers'
import { visibleCorner, zoomIn, zoomOut, zoomScale } from '../canvas/view/zoom'
import { TRANSPARENT } from '../canvas/pixels/codec'
import type { ColorFormat } from '../canvas/pixels/colorCode'
import { isPhone, startZoom } from '../canvas/view/pictureSize'
import * as commands from './commands/commands'
import { AboutDialog } from './dialogs/AboutDialog'
import { SettingsDialog } from './dialogs/SettingsDialog'
import { EditColorsDialog, type ColorTab } from './dialogs/EditColorsDialog'
import { loadCustomColors, saveCustomColors, withCustomColor } from './colors/customColors'
import { RestoreDialog } from './dialogs/RestoreDialog'
import { ResizeDialog } from './dialogs/ResizeDialog'
import { SaveDialog } from './dialogs/SaveDialog'
import { currentFile, showTitle, UNTITLED, type CurrentFile } from '../canvas/persistence/currentFile'
import { Ribbon, type RibbonTab } from './ribbon/Ribbon'
import { StatusBar } from './StatusBar'
import { loadViewOptions, saveViewOptions } from './viewOptions'
import { toolInfo } from './toolInfo'
import { DEFAULT_TEXT_STYLE, fitTextBox, type TextBox, type TextStyle, type UiTool, type ViewOptions, openHelp } from './ui'
import { useOverlaySize } from './workspace/useOverlay'
import { runMenuCommand } from './commands/menuCommands'
import { platform } from '../platform'
import { hasShortcutKey } from '../shortcut'
import { Workspace } from './workspace/Workspace'

/**
 * The editor window: ribbon, work area and status bar.
 *
 * Document settings (tool, colors, sizes) live in the engine; this holds
 * only view state (zoom, rulers, the ribbon tab), the web-layer tools (text
 * and magnifier) and the text box being edited, and handles the keyboard
 * shortcuts.
 */
export function MainWindow() {
  const engine = useEngine()
  const state = useSyncExternalStore(engine.subscribe, engine.getState)
  const selectionSize = useOverlaySize(engine)
  const [zoom, setZoom] = useState(() => startZoom(engine.width))
  const [view, setView] = useState<ViewOptions>(loadViewOptions)
  useEffect(() => saveViewOptions(view), [view])
  const [tab, setTab] = useState<RibbonTab>('home')
  const [uiTool, setUiTool] = useState<UiTool>(null)
  const [text, setText] = useState<TextBox | null>(null)
  const [textStyle, setTextStyle] = useState<TextStyle>(DEFAULT_TEXT_STYLE)
  const [resizeOpen, setResizeOpen] = useState(false)
  const [restoreOpen, setRestoreOpen] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  /** The Save as dialog (browsers), open with the name it starts from. */
  const [saveAs, setSaveAs] = useState<CurrentFile | null>(null)
  const [editColorsOpen, setEditColorsOpen] = useState(false)
  const [colorTab, setColorTab] = useState<ColorTab>('grid')
  const [colorFormat, setColorFormat] = useState<ColorFormat>('HEX')
  const [customColors, setCustomColors] = useState(loadCustomColors)
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null)
  const [gripSize, setGripSize] = useState<{ w: number; h: number } | null>(null)

  // Text is drawn in Color 1, on Color 2 when opaque.
  const effectiveStyle: TextStyle = useMemo(
    () => ({
      ...textStyle,
      // Letters can't be transparent; a box with a transparent Color 2 has no background.
      color: state.primary === TRANSPARENT ? '#000000' : state.primary,
      background: textStyle.background === null || state.secondary === TRANSPARENT ? null : state.secondary,
    }),
    [textStyle, state.primary, state.secondary],
  )

  useEffect(() => saveCustomColors(customColors), [customColors])

  /** File > New. On a phone the new picture fits the screen, zoom included. */
  const newPicture = useCallback(() => {
    if (commands.newFile(engine) && isPhone()) setZoom(startZoom(engine.width))
  }, [engine])

  // A reloaded tab shows its file's name again; a fresh one keeps the page's own title.
  useEffect(() => {
    if (currentFile()) showTitle()
  }, [])

  // The open text box, readable from callbacks without re-creating them.
  const textRef = useRef<TextBox | null>(null)
  useEffect(() => {
    textRef.current = text
  }, [text])

  /** Stamps the text box into the image (one undo step) and closes it. */
  const commitText = useCallback(() => {
    const box = textRef.current
    textRef.current = null
    // Side effects stay out of state updaters: StrictMode runs those twice.
    if (box && box.text.trim()) {
      const pixels = renderText(box.text, box.w, box.h, effectiveStyle)
      engine.stamp(box.x, box.y, box.w, box.h, pixels)
    }
    setText(null)
  }, [engine, effectiveStyle])
  const commitTextRef = useRef(commitText)
  useEffect(() => {
    commitTextRef.current = commitText
  }, [commitText])

  /**
   * Save writes under the picture's name; before the picture has one, and for
   * Save as…, a browser asks with its dialog and the Mac app with its panel.
   */
  const save = useCallback(
    (asNew: boolean) => {
      commitTextRef.current()
      if (platform.nativeFiles) return platform.requestSave(asNew)
      const file = currentFile()
      if (file && !asNew) void commands.downloadPicture(engine, file)
      else setSaveAs(file ?? { base: UNTITLED, format: 'png' })
    },
    [engine],
  )

  /** Opens, updates or closes the text box; the Text tab shows while it is open. */
  const changeText = (box: TextBox | null) => {
    if (box && !text) setTab('text')
    if (!box && tab === 'text') setTab('home')
    setText(box && fitTextBox(box, effectiveStyle, state.height, canvasMeasure(effectiveStyle)))
  }
  // A bigger font or bolder style can need more lines too.
  useEffect(() => {
    const box = textRef.current
    if (!box) return
    const fitted = fitTextBox(box, effectiveStyle, state.height, canvasMeasure(effectiveStyle))
    if (fitted !== box) setText(fitted)
  }, [effectiveStyle, state.height])
  // Committing closes the box too.
  const shownTab: RibbonTab = !text && tab === 'text' ? 'home' : tab

  const selectTool = (tool: Tool | Exclude<UiTool, null>) => {
    commitText()
    if (tool === 'text' || tool === 'magnifier') {
      engine.setTool(Tool.None)
      setUiTool(tool)
    } else {
      setUiTool(null)
      engine.setTool(tool)
    }
  }

  // Every way to paste puts the image at the top-left of what shows: at the
  // picture's own corner it could be scrolled out of view, as if nothing came.
  const scrollerRef = useRef<HTMLDivElement>(null)
  const pasteCorner = useCallback(() => {
    const scroller = scrollerRef.current
    return scroller ? visibleCorner(scroller.scrollLeft, scroller.scrollTop, zoomScale(zoom), AREA_SHIFT) : { x: 0, y: 0 }
  }, [zoom])

  // A platform with its own menu bar (the Mac app) runs its commands here and
  // enables Undo, Redo, Cut, Copy and Crop from this state; a browser ignores both.
  useEffect(() => {
    return platform.onMenuCommand((command, arg) =>
      runMenuCommand(
        {
          engine,
          commitText: () => commitTextRef.current(),
          setUiTool,
          setZoom,
          setView,
          openResize: () => setResizeOpen(true),
          openRestore: () => setRestoreOpen(true),
          pasteCorner,
        },
        command,
        arg,
      ),
    )
  }, [engine, pasteCorner])
  useEffect(() => {
    platform.reportState({ canUndo: state.canUndo, canRedo: state.canRedo, hasSelection: state.hasSelection })
  }, [state.canUndo, state.canRedo, state.hasSelection])

  // Paste from the system clipboard (Ctrl+V and the browser's paste event).
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'TEXTAREA' || (e.target as HTMLElement)?.tagName === 'INPUT') return
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'))
      if (!file) return
      e.preventDefault()
      void import('../canvas/pixels/files').then(async ({ decodeImage }) => {
        commitTextRef.current()
        setUiTool(null)
        commands.pasteImage(engine, await decodeImage(file), pasteCorner())
      })
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [engine, pasteCorner])

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const mod = hasShortcutKey(e)
      const key = e.key.toLowerCase()
      const editingText = (e.target as HTMLElement)?.tagName === 'TEXTAREA'
      const inField = editingText || (e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'SELECT'
      if (e.key === 'Escape') {
        if (editingText) setText(null)
        else engine.cancel()
        return
      }
      if (inField || platform.ownsShortcut(e)) return
      if (e.key === 'F1') {
        e.preventDefault()
        openHelp()
        return
      }
      const run = (action: () => void) => {
        e.preventDefault()
        action()
      }
      if (mod && key === 'z') run(() => (e.shiftKey ? engine.redo() : engine.undo()))
      else if (mod && key === 'y') run(() => engine.redo())
      else if (mod && key === 'a') run(() => (setUiTool(null), engine.selectAll()))
      else if (mod && key === 'c') run(() => void commands.copy(engine))
      else if (mod && key === 'x' && e.shiftKey) run(() => engine.crop())
      else if (mod && key === 'x') run(() => void commands.cut(engine))
      else if (mod && key === 's') run(() => save(e.shiftKey))
      else if (mod && key === 'o') run(() => void commands.openFile(engine))
      // N, W and R stay the browser's: new window, close tab, reload.
      else if (mod && key === 'g') run(() => setView((v) => ({ ...v, gridlines: !v.gridlines })))
      else if (mod && (key === '=' || key === '+')) run(() => setZoom((z) => zoomIn(z)))
      else if (mod && key === '-') run(() => setZoom((z) => zoomOut(z)))
      else if (e.key === 'Delete' && state.hasSelection) run(() => engine.deleteSelection())
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [engine, state.hasSelection, save])

  const resizeBase = resizeOpen ? engine.selectionOrImageSize() : null

  return (
    <div className="app">
      <Ribbon
        engine={engine}
        state={state}
        uiTool={uiTool}
        onTool={selectTool}
        tab={shownTab}
        onTab={setTab}
        textActive={text !== null}
        textStyle={textStyle}
        onTextStyle={setTextStyle}
        view={view}
        onView={setView}
        zoom={zoom}
        onZoom={setZoom}
        onNew={newPicture}
        onPaste={() => (commitText(), setUiTool(null), void commands.paste(engine, pasteCorner))}
        onRestore={() => setRestoreOpen(true)}
        onSave={save}
        onEditColors={() => setEditColorsOpen(true)}
        onResizeDialog={() => (commitText(), setResizeOpen(true))}
        onAbout={() => setAboutOpen(true)}
        onSettings={() => setSettingsOpen(true)}
        customColors={customColors}
      />
      <Workspace
        engine={engine}
        scrollerRef={scrollerRef}
        state={state}
        uiTool={uiTool}
        zoom={zoom}
        onZoom={(z) => setZoom(z)}
        view={view}
        text={text}
        onText={changeText}
        onCommitText={commitText}
        textStyle={effectiveStyle}
        onPointer={setPointer}
        onGripSize={setGripSize}
      />
      {view.statusBar && (
        <StatusBar pointer={pointer} size={gripSize ?? selectionSize} width={state.width} height={state.height} tool={toolInfo(state.tool, uiTool)} zoom={zoom} onZoom={setZoom} />
      )}
      {editColorsOpen && (
        <EditColorsDialog
          color={state.slot === 2 ? state.secondary : state.primary}
          customColors={customColors}
          tab={colorTab}
          onTab={setColorTab}
          format={colorFormat}
          onFormat={setColorFormat}
          onCancel={() => setEditColorsOpen(false)}
          onOk={(hex) => {
            setEditColorsOpen(false)
            engine.setActiveColor(hex)
            setCustomColors((list) => withCustomColor(list, hex))
          }}
        />
      )}
      {resizeBase && (
        <ResizeDialog
          width={resizeBase.w}
          height={resizeBase.h}
          allowSkew={!state.hasSelection}
          onCancel={() => setResizeOpen(false)}
          onOk={(w, h, sh, sv) => {
            setResizeOpen(false)
            engine.resizeAndSkew(w, h, sh, sv)
          }}
        />
      )}
      {saveAs && (
        <SaveDialog
          file={saveAs}
          onCancel={() => setSaveAs(null)}
          onSave={(file) => {
            setSaveAs(null)
            void commands.downloadPicture(engine, file)
          }}
        />
      )}
      {restoreOpen && (
        <RestoreDialog
          onClose={() => setRestoreOpen(false)}
          onRestore={(id) => {
            commitText()
            setRestoreOpen(false)
            commands.restorePicture(engine, id)
          }}
        />
      )}
      {aboutOpen && <AboutDialog onClose={() => setAboutOpen(false)} />}
      {settingsOpen && <SettingsDialog onClose={() => setSettingsOpen(false)} />}
    </div>
  )
}
