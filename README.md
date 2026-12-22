<p align="center">
  <img src="modules/paint-web/public/icon-256.png" width="128" alt="Paint Forever icon">
</p>

# Paint Forever

A drawing app in the spirit of MS Paint, for the web and the Mac. All drawing
compute happens in a Rust/WASM module (`modules/paint-wasm`), run by the same
web app everywhere: in the browser, and inside a native macOS app (a thin
Swift shell around a web view) for the Mac App Store. Windows and Linux
(through the Tauri shell) and mobile may follow.

It is a port of our earlier native macOS app,
[PaintForever](https://github.com/densolo/paint-forever) (Swift/AppKit), which
is now archived. That app served as the reference implementation: its
behavior, tests and known bugs were the spec for this port.

Open the app in your browser:

- **https://paint-forever.dc8.app**
- **https://densolo.github.io/paint-forever-v4/** (the same app on GitHub Pages)
- https://densolo.github.io/paint-forever-v4/staging/ (staging: the newest build from `master`, before it is released to the two above)

On the Mac: Paint Forever 4.0 is in review for the Mac App Store.

![Paint Forever with a drawing made of shapes, brush strokes, fill and text](_docs/images/screenshot-drawing.png)

Pasting and annotating images, the everyday use: two pasted images, a box,
an arrow and text.

![A pasted web page and the app icon, annotated with a red box, an arrow and text](_docs/images/screenshot-annotate.png)

Both pictures are drawn with the page API (`window.paintForever`, see
[`api.md`](modules/paint-web/public/api.md)); `node scripts/readme-screenshots.mjs`
regenerates them from the live site (or `--url http://localhost:5173`).

## Layout

```
modules/
  paint-wasm/         # Rust + wasm-bindgen: the pixels and all drawing logic
  paint-web/          # Vite + React + TypeScript front end (the whole app UI)
  paint-mac-desktop/  # Native macOS app (Swift, WKWebView) for the Mac App Store
  paint-desktop/      # Tauri shell, kept for Windows and Linux (not released yet)
  paint-e2e/          # Playwright end-to-end tests
```

## Prerequisites

- [Rust](https://rustup.rs/) with the `wasm32-unknown-unknown` target
  (`rustup target add wasm32-unknown-unknown`)
- [`wasm-pack`](https://rustwasm.github.io/wasm-pack/installer/)
- [`cargo-watch`](https://crates.io/crates/cargo-watch) (`cargo install cargo-watch`)
- [`just`](https://github.com/casey/just)
- Node.js + [`pnpm`](https://pnpm.io/) (or run `corepack enable` — Node ships
  Corepack, which provides `pnpm` without a separate global install)
- Xcode (macOS 14+ app), only needed for the Mac app recipes (`build-mac`,
  `run-mac`, `test-mac`, `archive-mac`)
- [Tauri CLI](https://v2.tauri.app/start/prerequisites/) (`cargo install tauri-cli --version "^2"`)
  and its platform prerequisites, only needed for `build-desktop` / `dev-desktop`

## Entry points

- `just dev` — builds the wasm module once, then runs a `cargo watch` rebuild
  loop for paint-wasm alongside the Vite dev server. Open the printed
  localhost URL and draw on the canvas.
- `just test` — Rust tests of the core, then the web app's Vitest tests;
  `just test-e2e` runs the Playwright tests.
- `just build-mac` / `just run-mac` — builds the web app, then the native
  macOS app around it (ad hoc signed), and opens it; `just test-mac` runs its
  unit, integration and UI tests.
- `just upload-mac` — a Release archive signed for the App Store, uploaded to
  App Store Connect for TestFlight (needs the team's Apple account in Xcode).

See the `justfile` for the full list of recipes.

## Notes

- The Tauri shell (`modules/paint-desktop`, `just build-desktop`) builds a
  desktop app around the same web build; it is kept for a later Windows and
  Linux release. Its `tauri.conf.json` holds the app version for every
  platform.
- iOS/Android targets aren't scaffolded yet.

## License

MIT, see [LICENSE](LICENSE).
