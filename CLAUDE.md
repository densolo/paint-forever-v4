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
- `document.rs`: `Document` owns the committed `image` layer, a transparent `preview` layer for the tool's work in progress, the active tool, `Settings` (primary and secondary colors, line, eraser and brush thicknesses, brush style, transparent selection, screen scale), an outbox of commit patches, a `version` counter and dirty rectangle, and the image changes for persistence. Gestures: `begin_stroke` / `add_point` / `end_stroke` / `cancel`; `set_tool`; `settle` (cancel a stroke, commit pending work). Also `tick` (airbrush), selection commands (`select_all`, `delete_selection`, `crop`, `paste`, `copy_selection`), image operations, `stamp` (text pixels, one undo step), `load_image`, `take_events` (picked colors). History primitives: `take_patch`, `apply_patch`; persistence: `take_image_changes`, `write_image`.
- **Commit** (Swift's `persistInstrument`): `tool.finish` → copy the image pixels under `preview.content()` → blend the preview over the image → push a `Patch` (the old pixels) into the outbox → clear the preview. It happens when `pointer_up` returns `Outcome::Commit` (stroke tools: one stroke = one undo step), or on `set_tool` / `settle` / `apply_patch` while the tool `has_drawing()`.
- `tools/`: the `Tool` trait (Swift's `BaseInstrument`): pointer events in image coordinates, painting only into the preview through `ToolContext`. UI chrome (frames, grips, cursors) belongs to the web layer; a tool describes it through `overlay()`. Tools: `pencil`, `eraser`, `fill` (scanline, exact color match), `picker` (reports the color as an event), `selection` (rectangle and free-form: floating pixels, move, grips, transparent mode), `frame.rs` (grips, move/resize, Shift ratios and `Orientation`, shared by the selection and the shapes), `shapes/` (`ShapeTool`: the box shapes, one file of geometry each, editable in a frame until the next press outside, outline and fill; `line.rs`, editable until the next press), `brush/` (nine styles; `texture.rs` reads the masks in `assets/`), `none` (the web layer's text and magnifier tools).
- `patch.rs`: `Patch` (a rectangle and the pixels on the other side of a change) and `PatchError`. **The undo history itself lives in the web layer** (`canvas/history.ts`); `apply_patch` swaps a patch into the image and returns the inverse.
- `raster.rs`: pixel-exact strokes (pencil, line, eraser: odd widths centered on the pixel, even widths on its corner) and antialiased coverage for brushes. `ops.rs`: rotate, flip, resize, skew, canvas size, crop; they replace the whole image, so their `Patch` is `whole` and restores the size too.
- `sample.rs`: `brush_sample`, an example stroke of a brush style on a fresh `Document`, for the brush picker.
- `assets/*.mask`: brush textures, 8-bit masks made from the Swift PNGs (generated with ChatGPT; see `assets/README.md`) by `scripts/convert_textures.py` (trimmed and made seamless), embedded with `include_bytes!`. Rerun the script to change them; never edit the masks by hand.
- `bitmap.rs` (`Bitmap`, the pixel primitive), `layer.rs` (`Layer`: a `Bitmap` with `content` and `damage` rectangles), `geom.rs` (`Point` in `f64`, `Rect`), `color.rs` (`Rgba`, unpremultiplied "source over").
- `wasm_api/`: the only `#[wasm_bindgen]` code, one item per file: `editor.rs` (`Editor` wraps `Document`; `image_ptr` / `preview_ptr` / `byte_len` expose the layers; `version()` and `take_dirty()` drive redraws), `tool.rs` (the `Tool` enum for JS), `button.rs` (`PointerEvent.button` → `Button`). These types only convert and forward: **no editing logic in `Editor`**. Anything that decides something goes in `Document`, where native tests reach it.
- Keep pure logic in plain Rust modules that compile and test natively; keep `#[wasm_bindgen]` to the thin `wasm_api` layer.

### paint-web (`modules/paint-web/src`)
- `canvas/engine.ts`: `Engine` owns one WASM `Editor` and the `History` (create with `Engine.create`, which restores a snapshot and replays the log tail; end with `dispose`) and exposes the actions (`beginStroke`, `undo`, `setTool`, ...). Every action goes through its private `run`: apply, drain the commit patches into the history, number and record the action, update the undo state (`subscribe` / `getHistory` for `useSyncExternalStore`), notify `onAction` listeners. Undo/redo = `settle` → drain → `history.undo(step => editor.apply_patch(...))`. `layerImageData` gives the renderer `ImageData` backed by WASM memory. The WASM module itself is loaded once per page. A WASM rebuild hot-updates this module, which reloads the page.
- `canvas/renderer.ts`: `Renderer` draws the two layers onto two stacked canvases on every animation frame where the engine's version changed, putting only the dirty rectangle. Read-only.
- `canvas/history.ts`: `History`, the undo and redo stacks of `Step`s (pixels in JS memory), a 128 MiB budget (oldest dropped, newest kept), and change tracking for incremental saves. Unit-tested with Vitest.
- `canvas/callLog.ts`: `CallLog`, the actions since the last save as `[seq, call]` in `sessionStorage` (flushed on `pagehide`), trimmed after each save.
- `canvas/persistence/`: reload recovery. `session.ts` (`openPersistence`, once per page: tab identity, store, this tab's snapshot), `tabIdentity.ts` (tab id in `sessionStorage` + a Web Lock to detect duplicated tabs), `snapshotStore.ts` (IndexedDB: manifests, 256 × 256 image tiles, steps; one transaction per save), `autosaver.ts` (saves changed tiles and steps 1 s after the last change, at most every 5 s, on page hide; never while `hasPendingWork()`: mid-stroke or with uncommitted tool work), `tiles.ts` (tile math).
- `agent/agentApi.ts`: `window.paintForever`, a JavaScript API for AI agents and scripts (draw lines, shapes, text, pasted images; read pixels; export PNG; undo), built only on `Engine` actions, so every call is logged, saved and one undo step. Installed by `EngineProvider` for the engine it keeps. Its docs are `public/api.md` (served at `/api.md`) and the short reference in `agent/help.ts` (returned by `help(topic?)`, no fetch): keep both in step. Search: `index.html`, `help.html` and `privacy.html` carry their own title, description, canonical URL and Open Graph tags (the home page also JSON-LD); `public/sitemap.xml` and `robots.txt` list the pages; the static pages link each other by clean URL (`/help`, `/privacy`), which Cloudflare serves. Agents find the API through a visually hidden note in `index.html`, a `console.info` line, and `public/llms.txt`. `public/llms.txt` describes the app for AI models and links to them.
- `canvas/EngineProvider.tsx` and `canvas/engineContext.ts`: the provider opens persistence, creates the engine once from the tab's snapshot, starts the `Autosaver`, and disposes of both on unmount; components call `useEngine()`. No module-level singletons besides the WASM load and the persistence session.
- The engine owns the document settings (tool, colors, sizes, brush, selection mode): `EngineState` through `subscribe` / `getState`, every change logged and saved in the manifest. `codec.ts`: base64 for pixel payloads in the call log (paste, text, open). `zoom.ts`, `rulers.ts`, `textRaster.ts` (Canvas 2D text → pixels for `stamp`), `files.ts` (decode, PNG encode, download, clipboard): pure helpers with Vitest tests.
- `components/MainWindow.tsx`: view state (zoom, rulers, gridlines, ribbon tab), the web-layer tools (text, magnifier), the text box, keyboard shortcuts. `Ribbon.tsx` (Home, View, Text tabs; `BrushPicker.tsx`: the Brushes button's grid of sample strokes drawn by the core; `ShapeGallery.tsx`: the shapes grid with icons from the core's geometry and the Outline / Fill menus, folded into one button below 1140 px), `Workspace.tsx` (canvases and `Renderer`, pointer input with coalesced moves, airbrush ticks, canvas grips, SVG overlay for selection frames and gridlines, the text editor, rulers), `StatusBar.tsx`, `ResizeDialog.tsx`, `AboutDialog.tsx` (File > About; the help page is the static `public/help.html`, opened by the ? button, File > Help and F1; `public/privacy.html` is the privacy policy, also meant as the App Store privacy URL: keep it true when anything starts leaving the device), `commands.ts` (clipboard and file commands), `icons.tsx` (own SVG icons; the Swift app's icons8 assets are not copied, for licensing).
- **No side effects inside React state updaters**: StrictMode runs them twice in dev (it once stamped text twice).
- `errorReporting.ts`: anonymous reports of uncaught errors and unhandled rejections (message, stack, build, path; at most 5 per page, each once), production build on the live host only (`REPORTING_HOST`; never in dev or the Tauri apps, which serve the same build from `tauri://` or `tauri.localhost`), posted to `/api/errors`. `worker/` is the Cloudflare Worker in front of the static site (`wrangler.jsonc`: `main`, `assets`, Workers Logs on, invocation logs off): it only sees requests that match no file, keeps the allowed fields (`worker/report.ts`) and logs them. `public/privacy.html` describes exactly what a report holds: keep it true when either side changes. `public/manifest.webmanifest` makes the site installable.
- `src/wasm/` is wasm-pack output: generated, gitignored, never edited by hand.
- **Never cache the typed-array view on WASM memory.** `memory.grow()` detaches the `ArrayBuffer`, so the engine builds a fresh view for every read.

### paint-desktop (`modules/paint-desktop`)
- `tauri.conf.json`: its `version` is the app version for every platform (Vite reads it into `__APP_VERSION__`, shown in File > About with the build commit and date; `package.json`'s version is unused). `devUrl` is `http://localhost:5173`, `frontendDist` is `../paint-web/dist`. macOS bundle targets only. The app identifier is `app.dc8.paintforever.v4` (the `dc8.app` domain reversed; the Swift app is `app.dc8.paintforever`, so both install side by side). Don't change it after a release: the webview keeps its data, reload recovery included, in a folder named after it.
- `icons/icon.png` is the Swift app's icon (`AppIcon.appiconset/paint-forever-icon3.png`, 1024 px); paint-web's favicons (`public/favicon-16.png`, `favicon-32.png`, `icon-256.png`) are the same icon cropped to its rounded square (`sips -c 824 824 --cropOffset 100 101`, then `sips -z`), so they fill the tab icon like other sites' favicons. `public/favicon.ico` packs the 16 and 32 px files and a 48 px copy as PNG entries, for Safari and bookmarks, which ask for `/favicon.ico` directly. iOS and Android are not scaffolded yet (`cargo tauri ios init` / `android init` later).

## Build and test

| Command | What it does |
|---|---|
| `just build-wasm` | wasm-pack release build into `modules/paint-web/src/wasm` |
| `just dev` | `build-wasm`, then `cargo watch` (dev wasm builds) next to the Vite dev server |
| `just build-web` | `build-wasm` + `tsc -b && vite build` |
| `just dev-desktop` | Tauri dev window on the Vite dev server (start `just dev` first) |
| `just build-desktop` | `build-web` + `cargo tauri build` (release `.app` and `.dmg`) |
| `just test` | `build-wasm`, then `cargo test -p paint-wasm`, then `pnpm test` (Vitest) in paint-web |

`node scripts/readme-screenshots.mjs [--url …]` regenerates the README screenshots (`_docs/images/`) and the link-preview image (`public/og-image.png`): headless Chrome over the DevTools protocol, drawing with `window.paintForever` on the live site; rerun it after visible UI changes.

`.claude/launch.json` defines a `dev` configuration (`just dev` on port 5173) for the app's browser preview.
`.run/` holds shared IntelliJ IDEA / RustRover run configurations: one per `just` recipe (needs the "Just" plugin, `org.mvnsearch.plugins.justPlugin`; it runs in the Run tool window with the IDE's shell environment, so `~/.cargo/bin` is on `PATH`), `cargo test paint-wasm` (needs the Rust plugin), `Debug web (Chrome)` (JavaScript debugger on the dev server), and the compound `Dev + desktop` (`tauri dev` waits for the Vite server).

Toolchain: Rust (pinned in `rust-toolchain.toml`, with the `wasm32-unknown-unknown` target, clippy and rustfmt; rustup installs it on the first `cargo` run), `wasm-pack`, `cargo-watch`, `just`, Node 22 with `pnpm`, and `tauri-cli` 2 for the desktop recipes. CI reads the same file, so local and CI clippy always agree. Upgrade Rust on purpose: bump `channel`, fix any new clippy lints, and commit both together.

## Conventions
- **Rust-native tests are the main spec.** Behavior tests drive the core through a test driver modeled on the Swift `PaintDriver` (press/drag/release/stroke in top-left image coordinates, then read pixels back). When the core API changes, update the driver, not the tests. Known bugs are marked as such in the test (an `#[ignore = "known bug: ..."]` or an expected-failure table, as the Swift `BrushGapTests` does), and the marker is removed with the fix.
- **Unit tests** live next to their module in a sibling `<name>_tests.rs` file, declared at the end of `<name>.rs` with `#[cfg(test)] #[path = "<name>_tests.rs"] mod tests;`. The file is a child module, so `use super::*;` reaches private items. Don't put these files in `tests/`: Cargo compiles every `tests/*.rs` as a separate crate.
- **Behavior tests** that use only the public API (the `PaintDriver` ports) go in `modules/paint-wasm/tests/`, with shared helpers in `tests/support/` (`driver.rs`, readback macros `assert_pixel!` / `assert_rect!` / `assert_blank!`, `brush_cases.rs`, `stroke_reading.rs`). `BRUSH_TESTS_FULL=1` runs every brush case in `brush_gaps.rs`.
- Image-producing tests (picture sheets) write PNGs under `target/` and are opt-in through an environment variable, as in the Swift app (`BRUSH_SHEETS=1` writes `target/brush-sheets/*.png`, `SHAPE_SHEETS=1` writes `target/shape-sheets/shapes.png`).
- When porting Swift code or tests, name the Swift source in the plan, and port its findings (thresholds, known bugs) along with the code.
- Prefer small pure functions and plain data in Rust; avoid global state, so tests can run in parallel.
- TypeScript: React function components, no pixel data in props or state. Lint with `pnpm lint` (oxlint). Tests sit next to their module as `<name>.test.ts` (Vitest, Node environment). `vitest.setup.ts` loads the real WASM module (build it first), an in-memory IndexedDB (`fake-indexeddb`) and stand-ins for `sessionStorage`, `window` and `document`, so integration tests run the `Engine` on the real core: `engine.test.ts`, and `persistence/recovery.test.ts` for save → reload → restore.
- Don't edit generated output (`modules/paint-web/src/wasm/`, `modules/paint-desktop/gen/`, `target/`, `dist/`).
- Ask before installing tools or packages, before committing, and before anything outward-facing (creating a remote, pushing, opening PRs).

## Tasks and plans (`_docs/`)
- `_docs/tasks.md` tracks the work. **Active** holds what's in progress, **Backlog** holds what's next, and **Done** keeps a short dated record. Keep it current: when a task starts, move it to Active; when it's finished, move it to Done with the date and the PR or commit; when new work comes up, add it to Backlog.
- `_docs/plans/` stores a plan for each non-trivial piece of work, named `YYYY-MM-DD-<short-slug>.md` (the date the plan was made). Write the plan file before implementing, and update it if the approach changes along the way.
- Each plan starts with a **Prompt** section: the user's original request rewritten in clear, polished English and refined with facts from the code (the actual type, file and function names, and current behavior). Keep the user's intent and scope; don't add requirements they didn't ask for. After that come the plan itself (context, approach, steps, affected files, how it will be tested) and open questions.
- Link the plan from its task in `_docs/tasks.md`.
- `_docs/design.md` is the design overview for people: who owns the `Document`, where it lives, how pixels reach the screen, lifetime and persistence. Update it when ownership, layers or the render path change.
- `_docs/bootstrap-prompt.md` is the original prompt that produced the scaffold, kept for reference.
