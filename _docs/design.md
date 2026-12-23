# Design overview

How Paint Forever is put together at runtime: who creates the document, where it lives, how its pixels reach the screen, and how it survives a reload. For the reasoning behind the core design, see the [phase 2 plan](plans/2026-12-19-core-design.md) and the [history and recovery plan](plans/2026-12-19-reload-recovery.md); for the overall roadmap, see the [port plan](plans/2026-11-14-port-plan.md).

## Who owns the document

There is one `Document` per page. It lives inside WebAssembly memory; JavaScript holds a handle to it through `Engine`, and React holds the `Engine`. The undo history lives on the JavaScript side, next to the `Editor`.

```
App.tsx                   canvas size (800 × 600)
└─ EngineProvider.tsx     creates the Engine once (restoring this tab's save), starts the Autosaver,
   │                      provides the Engine via context, disposes on unmount
   ├─ Engine              canvas/engine/engine.ts: owns the Editor and the History, exposes the actions
   │  ├─ History          canvas/engine/history.ts: undo and redo stacks of patches, 128 MiB budget
   │  ├─ CallLog          canvas/engine/callLog.ts: the actions since the last save, in sessionStorage
   │  └─ Editor           paint-wasm/src/wasm_api/editor.rs, field `doc: Document`
   │     └─ Document      paint-wasm/src/document.rs
   │        ├─ image: Layer     the committed picture, Vec<u8> (800 × 600 × 4 ≈ 1.9 MB)
   │        ├─ preview: Layer   the tool's work in progress, transparent (≈ 1.9 MB)
   │        ├─ tool, settings   active tool; colors, thicknesses, brush style, selection mode
   │        └─ outbox           patches of new commits, until the Engine takes them
   ├─ Autosaver           canvas/persistence/autosaver.ts: saves changed tiles and steps to IndexedDB
   └─ MainWindow.tsx      view state (zoom, rulers, ribbon tab), text box, keyboard shortcuts
      ├─ Ribbon.tsx       tools, brushes, sizes, colors, image commands; reads engine.getState()
      ├─ Workspace.tsx    pointer events → engine actions; starts a Renderer; overlay, rulers
      └─ StatusBar.tsx    cursor position, selection size, image size, zoom
         └─ Renderer      canvas/engine/renderer.ts: draws the two layers onto two stacked canvases
```

### Who creates it
`EngineProvider` first opens this tab's persistence session (`openPersistence`: the tab id, the IndexedDB store and the tab's last save). Then it runs `Engine.create(800, 600, { log, snapshot })`, which:
1. loads the WASM module (once per page, shared by all engines) and runs `new Editor(width, height)`, which runs `Document::new` in Rust;
2. restores the save, if there is one: its image tiles go into the image, its steps into the `History`;
3. replays the `CallLog` entries newer than the save, and cancels a stroke the reload cut off.

The provider then starts an `Autosaver` and renders its children, so every component that calls `useEngine()` gets a working engine. On unmount it stops the autosaver and calls `engine.dispose()`, which flushes the log and frees the `Editor`.

React's StrictMode mounts twice in dev. The first engine is disposed as soon as it resolves, and only the second is used. Both restore from the same loaded save, so restoring never changes the save's objects.

### Where it lives
- **Pixels in WASM linear memory.** The `Editor`, the `Document` and both layers live in the module's linear memory, one large `ArrayBuffer` managed by Rust's allocator.
- **Undo steps in JS memory.** Each step's pixels are a JS `Uint8Array`, freed by the garbage collector when the step is dropped. WASM memory can grow but never shrink, so keeping history out of it keeps it at about the size of the two layers.
- **A thin handle on the JS side.** `Engine` holds the wasm-bindgen `Editor` object, a small JS wrapper around a pointer into WASM memory. A call such as `editor.begin_stroke(...)` runs the Rust method on that pointer.
- **Reached through context.** Components get the engine with `useEngine()`. The only page-wide singletons are the WASM module load and the persistence session (the tab identity), which are page-wide by nature.
- **No pixels in React.** The engine owns the document settings (tool, colors, sizes) and publishes them with the undo state as `EngineState` (`engine.subscribe` / `engine.getState`). React keeps only view state: zoom, rulers, the ribbon tab, and the text box being typed, which becomes pixels only when it is committed (`textRaster.ts` → `engine.stamp`).

### The layers in between
- **`Engine`** (JS) is the single owner of the `Editor` and the `History`. Every action goes through one private `run` method: apply it to the editor, move the patches of new commits into the history, number the action and record it in the `CallLog`, update the undo state for the UI, and notify the autosaver.
- **`History`** (JS) decides what undo and redo do: which step, which stack, what to drop when over budget. It never touches pixels itself; it hands a step to `Editor.apply_patch` and keeps what comes back.
- **`Renderer`** (JS) only reads: version, dirty rectangle, pixel views. It never changes the drawing. There is one per pair of canvases.
- **`Editor`** (`wasm_api/`) is the Rust binding layer. It converts JS values into core types (`Point`, `Button`, `ToolId`, `Patch`), forwards each call to `Document`, and converts the results back. It holds no editing logic.
- **`Document`** holds the pixel logic: it dispatches pointer events to the active tool, commits the preview into the image (producing a patch), applies patches, and tracks what changed for the display and for persistence.

## How pixels reach the screen

1. Pointer events in `Workspace.tsx` become engine actions: `engine.beginStroke`, `addPoint`, `endStroke`, `cancel`.
2. The active tool paints into the **preview** layer. When the stroke ends, `Document` blends the preview over the **image**, puts a patch with the pixels it replaced into its outbox, and clears the preview. The `Engine` moves the patch into the `History`.
3. Every visible change bumps `Document`'s **version** and grows its **dirty rectangle**.
4. Each animation frame, the `Renderer` compares `engine.version()`. On a change, it takes the dirty rectangle, gets each layer as `ImageData` backed directly by WASM memory (`engine.layerImageData`), and puts just that rectangle onto two stacked `<canvas>` elements: the image below, the preview above. The browser composites the preview's transparency.

**Transparent color.** A tool drawing with it doesn't paint into the preview, it cuts: the preview layer has a mask of how much to remove from the image below. A commit removes that first, then blends the preview over. While something is cut, the `Renderer` puts the image with its hole (`engine.cutPixels`) on the image canvas, because a canvas on top can't make a hole in the one below. The checkers are the page's CSS background, never part of the picture.

When the image size changes (crop, rotate, resize, canvas size), the `Renderer` resizes both canvases and redraws everything. Zoom is CSS scaling of the canvases with `image-rendering: pixelated`; selection frames, grips and gridlines are an SVG overlay drawn from `engine.overlay()`, at screen resolution.

Nothing is copied into JS-owned arrays for drawing, and the view on WASM memory is never cached, because `memory.grow()` detaches the old `ArrayBuffer`.

## Undo and redo

A **patch** is a rectangle plus the pixels on the other side of a change. A commit produces one holding the pixels from *before* the commit. Applying a patch swaps its pixels into the image and returns the pixels it replaced, which is the patch that reverts it. So undo and redo are the same operation:

1. `editor.settle()`: cancel a stroke in progress, and commit a tool's pending work (its patch goes into the history first, so this undo removes it).
2. `history.undo(...)` pops the newest step and calls `editor.apply_patch(step)`.
3. The returned pixels replace the step's pixels, and the step moves to the redo stack.

Operations that change the image size (crop, rotate, resize, skew, canvas size) produce a **whole-image** patch: the whole old image, at its old size. Applying one swaps the whole image and returns the current one, so undo restores the size too.

A new commit clears the redo stack. Over 128 MiB, the oldest steps are dropped; the newest is always kept.

## Lifetime and persistence

- **One page.** The engine lives as long as the `EngineProvider`, which is the whole page today.
- **Reload recovery.** A reload wipes WASM memory, but the drawing and its undo history come back, in dev and in production:
  - The **`Autosaver`** saves the document to IndexedDB 1 s after the last change, at least every 5 s during continuous editing, and right away when the page is hidden; never during a stroke or while the tool holds uncommitted work (an editable shape or line, a moved selection: only the preview shows it, and the save would trim the log entries that recreate it), and not at all when nothing changed. A save writes only the 256 × 256 image tiles and the undo steps that changed since the previous save, plus a manifest (the stack layout and `seq`, the number of actions it includes), in one transaction.
  - The **`CallLog`** keeps the actions since the last save in `sessionStorage`, numbered by `seq`, and drops them once a save includes them. It is flushed on `pagehide`, so an action just before a reload isn't lost.
  - **On load**, the engine restores the save and replays the newer actions.
- **Per tab.** Records are keyed by a tab id kept in `sessionStorage`, which survives a reload and is separate per tab. A Web Lock per tab id detects a duplicated tab ("Duplicate tab" copies `sessionStorage`); the duplicate takes a new id and copies the original's records. Records of closed tabs are deleted after 7 days.
- **No files yet.** Open and save through Tauri come in phase 5, and a "New image" command should then clear the tab's records.
- **Multiple windows (later).** Each Tauri window is its own webview, so each gets its own WASM instance and its own `Document`. No shared global state is needed, unlike the Swift app's `ContentModel.shared`.

## The history, the save and the call log

| | `History` (`history.ts`) | Save (IndexedDB, `snapshotStore.ts`) | `CallLog` (`callLog.ts`) |
|---|---|---|---|
| Purpose | Undo and redo | Restore the document after a reload | Cover the actions since the last save |
| Stores | Patches: rectangle + pixels | Image tiles, history steps, manifest | Inputs: the actions (`begin`, `point`, `undo`, ...) |
| Lives in | JS memory | IndexedDB, per tab | `sessionStorage`, per tab |
| Survives a reload | Through the save | Yes | Yes |
| Size | 128 MiB budget | Same as the history, plus the image | A few seconds of actions |

- **Why not undo by replaying the log?** It gets slower as the history grows, and it requires every tool to stay deterministic forever. The log is only replayed for the few seconds after the last save.
- **Why not `sessionStorage` for pixels?** It holds about 5 MB of strings per origin; one 800 × 600 image is 1.9 MB raw and about 5 MB as a string. IndexedDB stores binary data directly and has a far larger quota.

## AI agents
`window.paintForever` (`src/agent/agentApi.ts`) lets code running in the page draw through the same `Engine` actions as the UI, so its work shows on screen, undoes step by step and survives a reload like any other. It holds no state of its own. Docs: `public/api.md`; `public/llms.txt` points AI models to them.

## Hosting and error reports

The web version is a Cloudflare Worker with static assets (`modules/paint-web/wrangler.jsonc`), deployed by `.github/workflows/deploy.yml` on every push to `master`. Requests for the app's files are served from the assets directly; only requests that match no file reach the Worker script (`worker/index.ts`).

The script handles one route, `POST /api/errors`. The production web build reports uncaught errors and unhandled promise rejections there (`src/errorReporting.ts`): the message, the stack, the build (the commit), the page path, at most five per page load and each message once, skipping noise from extensions and other origins. The Worker refuses anything over 8 KB, keeps only those fields plus the user agent (`worker/report.ts`) and writes one log line to Workers Logs, which keeps it for a few days. Per-request invocation logs are off, so nothing else is stored. Pictures, typed text and the clipboard never leave the page; the privacy policy (`public/privacy-web.html`) says exactly this.

