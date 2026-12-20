# Tasks

Plans for larger tasks live in [plans/](plans/), named `YYYY-MM-DD-<slug>.md`. The overall plan is the [port plan](plans/2026-11-14-port-plan.md).

## Active

### Shapes ([plan](plans/2026-12-20-shapes.md))
- [x] `tools/frame.rs`: grips, move/resize, orientation, shared with the selection.
- [x] `tools/shapes/`: `Shape` trait, `ShapeTool`, one file per shape (18 box shapes), Line moved in (Shift snaps it to 45°).
- [x] Outline and Fill (none or solid; thick outlines mitered), Shift, rotate and flip of an editable shape.
- [x] Tests: unit, behavior (`tests/shapes.rs`), opt-in sheet `SHAPE_SHEETS=1`, Vitest for the engine actions and recovery.
- [x] Web: `Tool.Shape`, settings, Shapes gallery (folds into a button in narrow windows), Outline and Fill menus.
- [x] Autosaver waits while tool work is uncommitted, so an editable shape, line or moved selection survives a reload.
- [x] Browser check.
- [x] Reviewed; committed.
- [ ] Curve and Polygon (second step).

### Port the rest of the Swift app ([plan](plans/2026-12-20-full-port.md))
- [x] Core: rasterizer, pencil, eraser, fill, picker, line, rectangle and free-form selection, brushes (all nine styles, textures from the Swift assets), image operations with whole-image undo, text stamp.
- [x] Rust behavior tests modeled on `PaintDriver` (`modules/paint-wasm/tests/`): ports of the Swift tool, operation, scenario and brush tests, `BrushGapTests` with `StrokeReading`, the opt-in brush sheet (`BRUSH_SHEETS=1`).
- [x] Web: engine API and state for every action, size changes and settings in persistence, MS Paint ribbon (Home, View, Text), workspace with zoom, rulers, gridlines, canvas grips, selection frame, text editing, status bar, Resize and Skew dialog, files and clipboard, shortcuts.
- [x] Vitest: zoom, rulers, text layout, UI helpers, engine actions, recovery with size and settings changes.
- [x] Browser check of the tools and commands.
- [x] Reviewed by the user; committed and pushed.

### Brush picker with stroke previews ([plan](plans/2026-12-20-brush-picker.md))
- [x] Core `brush_sample` with unit tests; `Engine.brushSample`.
- [x] `BrushPicker`: the Brushes button opens a 3 x 3 grid of samples in Color 1.
- [x] The big Select and Brushes buttons open their menus.
- [x] App icon and favicons from the Swift app's icon (replaces Vite's favicon and the placeholder desktop icon).
- [x] Reviewed; committed and pushed.

## Backlog

- [ ] Playwright end-to-end tests (real reload, IndexedDB, Web Locks, two tabs, pointer input).
- [ ] Tauri: native open/save dialogs and multiple windows (needs the dialog and window plugins; ask before adding).
- [ ] Shapes beyond Line (Swift's `RectInstrument` was a stub).

## Done

- **2026-12-20 Undo history in the web layer, and reload recovery** ([plan](plans/2026-12-19-reload-recovery.md)): JS `History`, IndexedDB snapshots with the call-log tail, Vitest with the real WASM. Commit `090e810`.
- **2026-12-19 Phase 2: core design in Rust** ([plan](plans/2026-12-19-core-design.md)): document and preview layer, `Tool` trait, stroke API, undo by changed regions, version and dirty tracking; Rust pinned to 1.100.1. Commits `9f61d09`, `72e8699`, `f1c3c2f`, `eadbebb`.

### 2026-11-16: Phase 0, groundwork (`fec2524`)
- `CLAUDE.md`, `_docs/tasks.md`, and the [port plan](plans/2026-11-14-port-plan.md).
- Installed `cargo-watch`. `just test`, `just build-web` and `just dev` pass; `just build-desktop` builds the `.app` (the DMG step failed once, then passed).
- GitHub repo `densolo/paint-forever-v4` with CI (Rust fmt/clippy/tests, WASM and web build, lint). Added `Canvas::is_empty` for clippy.
- Decisions (confirmed 2026-12-19): undo by changed regions; Rust-native tests as the main spec, with a few Playwright end-to-end tests later.
