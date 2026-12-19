# Tasks

Plans for larger tasks live in [plans/](plans/), named `YYYY-MM-DD-<slug>.md`. The overall plan is the [port plan](plans/2026-11-14-port-plan.md).

## Active

### Phase 2: core design in Rust ([plan](plans/2026-12-19-core-design.md))
- [x] Fix the CI trigger (`master`, not `main`).
- [x] Document and preview layer.
- [x] `Tool` trait modeled on `BaseInstrument`, with the switch → persist lifecycle.
- [x] JS API: `begin_stroke` / `add_point` / `end_stroke` / `cancel`, `undo` / `redo`; a version counter and dirty rectangle.
- [x] Undo by changed regions, with a memory budget.
- [x] Web on the new API; the `sessionStorage` replay records API calls, and a WASM rebuild reloads the page.
- [x] Committed and pushed (`9f61d09`, `72e8699`). Both CI runs failed: CI used Rust 1.100, whose new clippy lint `chunks_exact_to_as_chunks` flagged the pixel loops in `bitmap.rs`.
- [x] Fix: `as_chunks::<4>()` instead of `chunks_exact(4)`; upgraded local Rust to 1.100.1 and pinned it in `rust-toolchain.toml`; CI uses `actions-rust-lang/setup-rust-toolchain`, which reads the pin.
- [x] Committed and pushed the fix (`f1c3c2f`); CI is green on Rust 1.100.1.

## Backlog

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

### 2026-11-16: Phase 0, groundwork (`fec2524`)
- `CLAUDE.md`, `_docs/tasks.md`, and the [port plan](plans/2026-11-14-port-plan.md).
- Installed `cargo-watch`. `just test`, `just build-web` and `just dev` pass; `just build-desktop` builds the `.app` (the DMG step failed once, then passed).
- GitHub repo `densolo/paint-forever-v4` with CI (Rust fmt/clippy/tests, WASM and web build, lint). Added `Canvas::is_empty` for clippy.
- Decisions (confirmed 2026-12-19): undo by changed regions; Rust-native tests as the main spec, with a few Playwright end-to-end tests later.
