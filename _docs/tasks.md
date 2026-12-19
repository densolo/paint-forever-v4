# Tasks

Plans for larger tasks live in [plans/](plans/), named `YYYY-MM-DD-<slug>.md`. The overall plan is the [port plan](plans/2026-11-14-port-plan.md).

## Active

### Undo history in the web layer, and reload recovery ([plan](plans/2026-12-19-reload-recovery.md))
- [x] Install Vitest (5.1.2); `pnpm test` runs it.
- [x] Rust: patch outbox, `settle`, `apply_patch`, `in_gesture`, `take_image_changes`, `write_image`; removed `history.rs`.
- [x] JS `History` with Vitest tests; `Engine` uses it.
- [x] Persistence: tab identity, IndexedDB store, autosaver, call-log tail (now in production too).
- [x] Browser checks (found and fixed a StrictMode restore bug); `design.md`, CLAUDE.md.
- [x] Integration tests with the real WASM in Vitest (`engine.test.ts`, `persistence/recovery.test.ts`; `fake-indexeddb` for the store). They found a known bug, marked in `dab_tests.rs`: a 1 px dab at whole coordinates paints nothing.
- [x] Committed and pushed; CI checked.

## Backlog

### Phase 3: test harness
- [ ] Playwright end-to-end tests (real reload, IndexedDB, Web Locks, two tabs, pointer input), with phase 4's UI.
- [ ] Rust driver modeled on `PaintDriver`, with pixel readback.
- [ ] `BrushStrokeCase`, `BrushInputMode`, `StrokeReading`.
- [ ] Brush picture sheet (PNG from `cargo test`, opt-in).
- [ ] Port `PencilToolTests`, `FillToolTests`, `UndoHistoryTests`.

### Phase 4: first complete slice
- [ ] Pencil with points joined by lines (fixes the 1 px dab known bug in `dab_tests.rs`).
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

## Done

- **2026-12-19 Phase 2: core design in Rust** ([plan](plans/2026-12-19-core-design.md)): document and preview layer, `Tool` trait, stroke API, undo by changed regions, version and dirty tracking; Rust pinned to 1.100.1. Commits `9f61d09`, `72e8699`, `f1c3c2f`, `eadbebb`.

### 2026-11-16: Phase 0, groundwork (`fec2524`)
- `CLAUDE.md`, `_docs/tasks.md`, and the [port plan](plans/2026-11-14-port-plan.md).
- Installed `cargo-watch`. `just test`, `just build-web` and `just dev` pass; `just build-desktop` builds the `.app` (the DMG step failed once, then passed).
- GitHub repo `densolo/paint-forever-v4` with CI (Rust fmt/clippy/tests, WASM and web build, lint). Added `Canvas::is_empty` for clippy.
- Decisions (confirmed 2026-12-19): undo by changed regions; Rust-native tests as the main spec, with a few Playwright end-to-end tests later.
