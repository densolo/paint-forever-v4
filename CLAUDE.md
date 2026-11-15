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
- `Canvas`: the RGBA buffer, `pixels_ptr()` / `len()` / `width()` / `height()`, and the first actions, `stroke` (one round dab) and `flood_fill`.
- The core design (document, preview layer, `Tool` trait, stroke API, undo by changed regions, version counter) is planned in phase 2 of the port plan and is not built yet.
- Keep pure logic in plain Rust modules that compile and test natively; keep `#[wasm_bindgen]` to a thin API layer.

### paint-web (`modules/paint-web/src`)
- `canvas/engine.ts`: initializes WASM, keeps an action log that is replayed from `sessionStorage` after a WASM reload in dev, and renders with `putImageData`.
- `components/PaintCanvas.tsx`: pointer events → engine actions. `components/Toolbar.tsx`: color and size.
- `src/wasm/` is wasm-pack output: generated, gitignored, never edited by hand.
- **Never cache the typed-array view on WASM memory.** `memory.grow()` detaches the `ArrayBuffer`, so `getPixelView()` re-derives it on every read.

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

Toolchain: Rust with the `wasm32-unknown-unknown` target, `wasm-pack`, `cargo-watch`, `just`, Node 22 with `pnpm`, and `tauri-cli` 2 for the desktop recipes.

## Conventions
- **Rust-native tests are the main spec.** Behavior tests drive the core through a test driver modeled on the Swift `PaintDriver` (press/drag/release/stroke in top-left image coordinates, then read pixels back). When the core API changes, update the driver, not the tests. Known bugs are marked as such in the test (an `#[ignore = "known bug: ..."]` or an expected-failure table, as the Swift `BrushGapTests` does), and the marker is removed with the fix.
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
- `_docs/bootstrap-prompt.md` is the original prompt that produced the scaffold, kept for reference.
