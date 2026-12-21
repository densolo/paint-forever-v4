<p align="center">
  <img src="modules/paint-web/public/icon-256.png" width="128" alt="Paint Forever icon">
</p>

# Paint Forever

A cross-platform drawing app (MS Paint analog) targeting web, macOS desktop
(via Tauri), and later iOS/Android (via Tauri mobile). All drawing compute
happens in a Rust/WASM module (`modules/paint-wasm`), loaded by the same
webview on every platform.

It is a port of our earlier native macOS app,
[PaintForever](https://github.com/densolo/paint-forever) (Swift/AppKit), which
is now archived. That app served as the reference implementation: its
behavior, tests and known bugs were the spec for this port.

Open the app in your browser:

- **https://paint-forever.dc8.app**
- **https://densolo.github.io/paint-forever-v4/** (the same app on GitHub Pages)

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
  paint-wasm/     # Rust + wasm-bindgen — canvas pixel buffer & drawing logic
  paint-web/      # Vite + React + TypeScript frontend
  paint-desktop/  # Tauri shell wrapping paint-web's built output
```

## Prerequisites

- [Rust](https://rustup.rs/) with the `wasm32-unknown-unknown` target
  (`rustup target add wasm32-unknown-unknown`)
- [`wasm-pack`](https://rustwasm.github.io/wasm-pack/installer/)
- [`cargo-watch`](https://crates.io/crates/cargo-watch) (`cargo install cargo-watch`)
- [`just`](https://github.com/casey/just)
- Node.js + [`pnpm`](https://pnpm.io/) (or run `corepack enable` — Node ships
  Corepack, which provides `pnpm` without a separate global install)
- [Tauri CLI](https://v2.tauri.app/start/prerequisites/) (`cargo install tauri-cli --version "^2"`)
  and its platform prerequisites, only needed for `build-desktop` / `dev-desktop`

## Entry points

- `just dev` — builds the wasm module once, then runs a `cargo watch` rebuild
  loop for paint-wasm alongside the Vite dev server. Open the printed
  localhost URL and draw on the canvas.
- `just build-desktop` — builds paint-web and bundles it into a native macOS
  app via Tauri.

See the `justfile` for the full list of recipes (`build-wasm`, `build-web`,
`dev-desktop`, `test`).

## Notes

- `modules/paint-desktop/icons/icon.png` is a placeholder — run
  `cargo tauri icon path/to/logo.png` (from `modules/paint-desktop`) to
  generate the full icon set from a real logo before shipping a release
  bundle with `just build-desktop`.
- iOS/Android targets aren't scaffolded yet; add them later with
  `cargo tauri ios init` / `cargo tauri android init` from `modules/paint-desktop`.

## License

MIT, see [LICENSE](LICENSE).
