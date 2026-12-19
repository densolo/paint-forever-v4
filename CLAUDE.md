# paint-forever-v4

A replica of Microsoft Paint (Windows 10/11 style) for the web and for desktop, with mobile planned. It is a port of the Swift/AppKit app at `~/dc8/PaintForever/PaintForever`, which is now maintenance only. That app is the **reference implementation**: its behavior, its tests and the bugs found in it are the spec for this port. Work in progress. The plan is in [`_docs/plans/2026-11-14-port-plan.md`](_docs/plans/2026-11-14-port-plan.md).

Stack: a Rust core compiled to WebAssembly, a React + TypeScript front end (Vite, pnpm), and a Tauri v2 shell for desktop.

## Big picture

```
modules/
  paint-wasm/     Rust crate (wasm-bindgen, cdylib + rlib). Owns the pixels and all drawing logic.
  paint-web/      Vite + React + TypeScript. UI chrome, input, and blitting pixels to a <canvas>.
  paint-desktop/  Tauri v2 shell. Loads paint-web (dev server URL or built dist/). No IPC yet.
justfile          Build orchestration (see below).
Cargo.toml        Workspace: paint-wasm, paint-desktop.
_docs/            Tasks and plans (see the last section).
```

- **All pixel work runs in WASM inside the webview**, the same way on every platform. `paint-desktop` does not depend on `paint-wasm`'s Rust code and never moves pixels over Tauri IPC.
- **Pixels live in WASM memory, never in React state.** JS sends small actions (pointer events, tool and color changes, undo/redo) and reads pixels out through a view on WASM memory.
- **Bitmap format:** 8-bit RGBA, **unpremultiplied**, origin at the **top-left**, 1 unit = 1 image pixel. (The Swift app uses BGRA premultiplied with a bottom-left origin. Convert coordinates and channel order when porting code or test expectations.)

### paint-wasm (`modules/paint-wasm/src`)
Design: [`_docs/plans/2026-12-19-core-design.md`](_docs/plans/2026-12-19-core-design.md).
- `document.rs`: `Document` owns the committed `image` layer, a transparent `preview` layer for the tool's work in progress, the active tool, `Settings` (primary and secondary colors, thickness), the `History`, a `version` counter and a dirty rectangle. Gestures: `begin_stroke` / `add_point` / `end_stroke` / `cancel`; `undo` / `redo`; `set_tool`.
- **Commit** (Swift's `persistInstrument`): `tool.finish` → save the image pixels under `preview.content()` → blend the preview over the image → push an undo step → clear the preview. It happens when `pointer_up` returns `Outcome::Commit` (stroke tools: one stroke = one undo step), or on `set_tool` / `undo` / `redo` while the tool `has_drawing()`.
- `tools/`: the `Tool` trait (Swift's `BaseInstrument`): pointer events in image coordinates, painting only into the preview through `ToolContext`. UI chrome (frames, grips, cursors) belongs to the web layer. `DabTool` and `FillTool` are placeholders until the phase 4 pencil.
- `history.rs`: each step stores only the changed rectangle; undo and redo swap those pixels with the image. Limited by a memory budget (128 MiB); the oldest steps go first.
- `bitmap.rs` (`Bitmap`, the pixel primitive), `layer.rs` (`Layer`: a `Bitmap` with `content` and `damage` rectangles), `geom.rs` (`Point` in `f64`, `Rect`), `color.rs` (`Rgba`, unpremultiplied "source over").
- `wasm_api/`: the only `#[wasm_bindgen]` code, one item per file: `editor.rs` (`Editor` wraps `Document`; `image_ptr` / `preview_ptr` / `byte_len` expose the layers; `version()` and `take_dirty()` drive redraws), `tool.rs` (the `Tool` enum for JS), `button.rs` (`PointerEvent.button` → `Button`). These types only convert and forward: **no editing logic in `Editor`**. Anything that decides something goes in `Document`, where native tests reach it.
- Keep pure logic in plain Rust modules that compile and test natively; keep `#[wasm_bindgen]` to the thin `wasm_api` layer.

### paint-web (`modules/paint-web/src`)
- `canvas/engine.ts`: `Engine` owns one WASM `Editor` (create with `Engine.create`, end with `dispose`) and exposes the actions (`beginStroke`, `undo`, `setTool`, ...). Every action goes through its private `run`: apply, record in the log, update the undo state (`subscribe` / `getHistory` for `useSyncExternalStore`). `layerImageData` gives the renderer `ImageData` backed by WASM memory. The WASM module itself is loaded once per page. A WASM rebuild hot-updates this module, which reloads the page.
- `canvas/renderer.ts`: `Renderer` draws the two layers onto two stacked canvases on every animation frame where the engine's version changed, putting only the dirty rectangle. Read-only.
- `canvas/callLog.ts`: `CallLog`, dev only. Records actions in `sessionStorage` (flushed on `pagehide`); `Engine.create` replays them, which rebuilds the drawing and its undo history after a reload. To be removed once open/save exists.
- `canvas/EngineProvider.tsx` and `canvas/engineContext.ts`: the provider creates the engine once and disposes of it on unmount; components call `useEngine()`. No module-level singletons.
- `components/MainWindow.tsx`: UI settings (tool, colors, size) in React state, pushed into the engine; keyboard shortcuts (Ctrl/Cmd+Z, Ctrl+Y, Shift+Cmd+Z, Escape). `PaintCanvas.tsx`: two stacked canvases, pointer events (coalesced moves included) → engine actions, right button = secondary color; starts a `Renderer`. `Toolbar.tsx`: tools, colors, size, undo/redo.
- `src/wasm/` is wasm-pack output: generated, gitignored, never edited by hand.
- **Never cache the typed-array view on WASM memory.** `memory.grow()` detaches the `ArrayBuffer`, so the engine builds a fresh view for every read.

### paint-desktop (`modules/paint-desktop`)
- `tauri.conf.json`: `devUrl` is `http://localhost:5173`, `frontendDist` is `../paint-web/dist`. macOS bundle targets only.
- `icons/icon.png` is a placeholder. iOS and Android are not scaffolded yet (`cargo tauri ios init` / `android init` later).

## Build and test

| Command | What it does |
|---|---|
| `just build-wasm` | wasm-pack release build into `modules/paint-web/src/wasm` |
| `just dev` | `build-wasm`, then `cargo watch` (dev wasm builds) next to the Vite dev server |
| `just build-web` | `build-wasm` + `tsc -b && vite build` |
| `just dev-desktop` | Tauri dev window on the Vite dev server (start `just dev` first) |
| `just build-desktop` | `build-web` + `cargo tauri build` (release `.app` and `.dmg`) |
| `just test` | `cargo test -p paint-wasm`, then `pnpm test` in paint-web (a stub so far) |

`.claude/launch.json` defines a `dev` configuration (`just dev` on port 5173) for the app's browser preview.
`.run/` holds shared IntelliJ IDEA / RustRover run configurations: one per `just` recipe (Shell Script, run in the IDE terminal so `~/.cargo/bin` is on `PATH`), `cargo test paint-wasm` (needs the Rust plugin), `Debug web (Chrome)` (JavaScript debugger on the dev server), and the compound `Dev + desktop` (`tauri dev` waits for the Vite server).

Toolchain: Rust (pinned in `rust-toolchain.toml`, with the `wasm32-unknown-unknown` target, clippy and rustfmt; rustup installs it on the first `cargo` run), `wasm-pack`, `cargo-watch`, `just`, Node 22 with `pnpm`, and `tauri-cli` 2 for the desktop recipes. CI reads the same file, so local and CI clippy always agree. Upgrade Rust on purpose: bump `channel`, fix any new clippy lints, and commit both together.

## Conventions
- **Rust-native tests are the main spec.** Behavior tests drive the core through a test driver modeled on the Swift `PaintDriver` (press/drag/release/stroke in top-left image coordinates, then read pixels back). When the core API changes, update the driver, not the tests. Known bugs are marked as such in the test (an `#[ignore = "known bug: ..."]` or an expected-failure table, as the Swift `BrushGapTests` does), and the marker is removed with the fix.
- **Unit tests** live next to their module in a sibling `<name>_tests.rs` file, declared at the end of `<name>.rs` with `#[cfg(test)] #[path = "<name>_tests.rs"] mod tests;`. The file is a child module, so `use super::*;` reaches private items. Don't put these files in `tests/`: Cargo compiles every `tests/*.rs` as a separate crate.
- **Behavior tests** that use only the public API (the phase 3 `PaintDriver` ports) go in `modules/paint-wasm/tests/`, with shared helpers in `tests/support/`.
- Image-producing tests (picture sheets) write PNGs under `target/` and are opt-in through an environment variable, as in the Swift app (`BRUSH_SHEETS=1`).
- When porting Swift code or tests, name the Swift source in the plan, and port its findings (thresholds, known bugs) along with the code.
- Prefer small pure functions and plain data in Rust; avoid global state, so tests can run in parallel.
- TypeScript: React function components, no pixel data in props or state. Lint with `pnpm lint` (oxlint).
- Don't edit generated output (`modules/paint-web/src/wasm/`, `modules/paint-desktop/gen/`, `target/`, `dist/`).
- Ask before installing tools or packages, before committing, and before anything outward-facing (creating a remote, pushing, opening PRs).

## Tasks and plans (`_docs/`)
- `_docs/tasks.md` tracks the work. **Active** holds what's in progress, **Backlog** holds what's next, and **Done** keeps a short dated record. Keep it current: when a task starts, move it to Active; when it's finished, move it to Done with the date and the PR or commit; when new work comes up, add it to Backlog.
- `_docs/plans/` stores a plan for each non-trivial piece of work, named `YYYY-MM-DD-<short-slug>.md` (the date the plan was made). Write the plan file before implementing, and update it if the approach changes along the way.
- Each plan starts with a **Prompt** section: the user's original request rewritten in clear, polished English and refined with facts from the code (the actual type, file and function names, and current behavior). Keep the user's intent and scope; don't add requirements they didn't ask for. After that come the plan itself (context, approach, steps, affected files, how it will be tested) and open questions.
- Link the plan from its task in `_docs/tasks.md`.
- `_docs/design.md` is the design overview for people: who owns the `Document`, where it lives, how pixels reach the screen, lifetime and persistence. Update it when ownership, layers or the render path change.
- `_docs/bootstrap-prompt.md` is the original prompt that produced the scaffold, kept for reference.
