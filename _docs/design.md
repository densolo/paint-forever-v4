# Design overview

How Paint Forever is put together at runtime: who creates the document, where it lives, and how its pixels reach the screen. For the reasoning behind the core design, see the [phase 2 plan](plans/2026-12-19-core-design.md); for the overall roadmap, see the [port plan](plans/2026-11-14-port-plan.md).

## Who owns the document

There is one `Document` per page. It lives inside WebAssembly memory; JavaScript holds a handle to it through `Engine`, and React holds the `Engine`.

```
App.tsx                   canvas size (800 × 600)
└─ EngineProvider.tsx     creates the Engine once, provides it via context, disposes on unmount
   ├─ Engine              canvas/engine.ts: owns the Editor, exposes the actions and the undo state
   │  ├─ CallLog          canvas/callLog.ts: dev only, records actions in sessionStorage
   │  └─ Editor           paint-wasm/src/wasm_api/editor.rs, field `doc: Document`
   │     └─ Document      paint-wasm/src/document.rs
   │        ├─ image: Layer     the committed picture, Vec<u8> (800 × 600 × 4 ≈ 1.9 MB)
   │        ├─ preview: Layer   the tool's work in progress, transparent (≈ 1.9 MB)
   │        ├─ tool, settings   active tool; primary and secondary colors, thickness
   │        └─ history          undo steps: only the changed rectangles' pixels
   └─ MainWindow.tsx      UI settings (tool, colors, size) in React state, keyboard shortcuts
      ├─ Toolbar.tsx      tool and color controls; Undo/Redo enabled from engine.getHistory()
      └─ PaintCanvas.tsx  pointer events → engine actions; starts a Renderer
         └─ Renderer      canvas/renderer.ts: draws the two layers onto two stacked canvases
```

### Who creates it
`EngineProvider` runs `Engine.create(800, 600, log)` when it mounts. That loads the WASM module (once per page, shared by all engines), runs `new Editor(width, height)`, which runs `Document::new` in Rust, and replays the `CallLog` in dev. The provider renders its children only once the engine is ready, so every component that calls `useEngine()` gets a working engine. On unmount it calls `engine.dispose()`, which flushes the log and frees the `Editor`.

React's StrictMode mounts twice in dev. The first engine is disposed as soon as it resolves, and only the second is used.

### Where it lives
- **In WASM linear memory.** The `Editor`, the `Document` and every pixel buffer live in the module's linear memory, one large `ArrayBuffer` managed by Rust's allocator.
- **A thin handle on the JS side.** `Engine` holds the wasm-bindgen `Editor` object, a small JS wrapper around a pointer into that memory. A call such as `editor.begin_stroke(...)` runs the Rust method on that pointer.
- **Reached through context.** Components get the engine with `useEngine()`; there are no module-level singletons. The one exception is the shared WASM module load, which is page-wide by nature.
- **No pixels in React.** `MainWindow` keeps only UI settings and pushes them into the engine (`engine.setTool`, `engine.setPrimaryColor`, ...).

### The layers in between
- **`Engine`** (JS) is the single owner of the `Editor`. Every action goes through one private `run` method: apply it to the editor, record it in the `CallLog` (if any), update the undo state for the UI.
- **`Renderer`** (JS) only reads: version, dirty rectangle, pixel views. It never changes the drawing. There is one per pair of canvases.
- **`Editor`** (`wasm_api/`) is the Rust binding layer. It converts JS values into core types (`Point`, `Button`, `ToolId`), forwards each call to `Document`, and converts the results back. It holds no editing logic.
- **`Document`** holds the logic: it dispatches pointer events to the active tool, commits the preview into the image as one undo step, runs undo and redo, and tracks what changed for the display.

## How pixels reach the screen

1. Pointer events in `PaintCanvas.tsx` become engine actions: `engine.beginStroke`, `addPoint`, `endStroke`, `cancel`.
2. The active tool paints into the **preview** layer. When the stroke ends, `Document` blends the preview over the **image**, saves the pixels it replaced as an undo step, and clears the preview.
3. Every visible change bumps `Document`'s **version** and grows its **dirty rectangle**.
4. Each animation frame, the `Renderer` compares `engine.version()`. On a change, it takes the dirty rectangle, gets each layer as `ImageData` backed directly by WASM memory (`engine.layerImageData`), and puts just that rectangle onto two stacked `<canvas>` elements: the image below, the preview above. The browser composites the preview's transparency.

Nothing is copied into JS-owned arrays, and the view on WASM memory is never cached, because `memory.grow()` detaches the old `ArrayBuffer`.

## Lifetime and persistence

- **One page.** The engine lives as long as the `EngineProvider`, which is the whole page today.
- **No saving yet.** The drawing is not stored anywhere; open and save through Tauri come in phase 5.
- **Dev reload.** In dev, the `CallLog` records every action in `sessionStorage` (see below). After a reload, or a Rust rebuild, which reloads the page, a fresh engine replays it. `sessionStorage` is per tab, so the drawing disappears when the tab closes. Production builds have no call log.
- **Multiple windows (later).** Each Tauri window is its own webview, so each gets its own WASM instance and its own `Document`. No shared global state is needed, unlike the Swift app's `ContentModel.shared`.

## Undo history vs. the call log

Both remember "what happened", but they are independent and solve different problems.

| | `History` (Rust, `history.rs`) | `CallLog` (JS, `callLog.ts`) |
|---|---|---|
| Purpose | Undo and redo | Rebuild the drawing after WASM memory is wiped (dev reload) |
| Stores | Pixels: for each step, the changed rectangle and the pixels on the other side of the change | Inputs: the actions (`begin`, `point`, `end`, `tool`, `undo`, ...) |
| Lives in | WASM memory, inside the `Document` | `sessionStorage` |
| Survives a reload | No | Yes, within the tab |
| Size limit | Memory budget (128 MiB), oldest steps dropped | Grows without limit until the tab closes |
| Builds | Production and dev | Dev only |

- **Neither knows about the other.** The `CallLog` never reads the history, and the `Document` doesn't know a log exists.
- **The log rebuilds the history as a side effect.** Replaying the actions re-runs every commit, so the history is recreated step by step, and recorded `undo` and `redo` actions are replayed too. That is why Undo still works after a dev reload.
- **Why not undo by replay?** The phase 2 plan weighed that option: undo by replaying the log from the start gets slower as the history grows, and it requires every tool to be deterministic forever. Changed regions were chosen instead; the log survives only as a dev convenience.
- **When the log goes,** after open/save exists, a reload will restore the picture but not its undo history, as in MS Paint.
