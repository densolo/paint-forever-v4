# Tasks

Plans for larger tasks live in [plans/](plans/), named `YYYY-MM-DD-<slug>.md`. The overall plan is the [port plan](plans/2026-11-14-port-plan.md).

## Active

### Phase 0: groundwork ([plan](plans/2026-11-14-port-plan.md))
- [x] `CLAUDE.md`, `_docs/tasks.md`, and the port plan.
- [x] Install `cargo-watch` (8.5.3).
- [x] Check the recipes (2026-11-15):
  - `just test`, `just build-web` and `just dev` pass; the watcher rebuilds WASM when `src/` changes.
  - `just build-desktop` builds the `.app`. The DMG step failed once, with no details from Tauri, and passed on a rerun. If it happens again, run `cargo tauri build --bundles dmg -v` to see the script's output.
- [ ] CI on GitHub Actions: Rust fmt/clippy/tests, the WASM build, and the web type check, build and lint. The workflow is drafted in `.github/workflows/ci.yml`; it runs once a GitHub repo exists (the user chose to create the repo later).
  - Added `Canvas::is_empty` so `clippy -D warnings` passes (`len_without_is_empty`).
- [ ] Confirm the open decisions: undo by changed regions; Rust-native tests as the main spec.

## Backlog

### Phase 2: core design in Rust
- [ ] Document and preview layer.
- [ ] `Tool` trait modeled on `BaseInstrument`, with the switch → persist lifecycle.
- [ ] JS API: `begin_stroke` / `add_point` / `end_stroke` / `cancel`, `undo` / `redo`; a version counter and dirty rectangle.
- [ ] Undo by changed regions.
- [ ] Decide what replaces the `sessionStorage` action-log replay.

### Phase 3: test harness
- [ ] Rust driver modeled on `PaintDriver`, with pixel readback.
- [ ] `BrushStrokeCase`, `BrushInputMode`, `StrokeReading`.
- [ ] Brush picture sheet (PNG from `cargo test`, opt-in).
- [ ] Port `PencilToolTests`, `FillToolTests`, `UndoHistoryTests`.

### Phase 4: first complete slice
- [ ] Pencil with points joined by lines.
- [ ] Fill.
- [ ] Palette with primary and secondary colors.
- [ ] Undo/redo, one stroke per step.
- [ ] Minimal ribbon and status bar with coordinates.

### Phase 5
- [ ] Zoom and rulers (`RulerUtils.marks`).
- [ ] Rectangle selection, clipboard, line tool.
- [ ] Texture brushes, crayon first, without the Swift bugs (see the port plan).
- [ ] Text, open/save through Tauri, multiple windows.

### Smaller items
- [ ] Replace the placeholder `modules/paint-desktop/icons/icon.png`.
- [ ] Web tests: `pnpm test` is a stub.

## Done
