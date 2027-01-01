# Tasks

Plans for larger tasks live in [plans/](plans/), named `YYYY-MM-DD-<slug>.md`. The overall plan is the [port plan](plans/2026-11-14-port-plan.md).

## Active

### Settings dialog (2026-12-23, [plan](plans/2026-12-23-settings-dialog.md))
- [x] A gear next to Help with a menu: Settings (saved pictures) and About; the File menu keeps only file commands.
- [x] Reviewed; committed.

### paint-wasm source folders (2026-12-23, [plan](plans/2026-12-23-rust-source-folders.md))
- [x] Move files into `pixels/` and `document/`; import paths only.
- [x] Split `document`, `tools/shapes/mod.rs` and `tools/brush/mod.rs`; `sample.rs` into `samples/`.
- [x] Reviewed; pushed.

### paint-web source folders (2026-12-23, [plan](plans/2026-12-23-web-source-folders.md))
- [x] Group `canvas/` and `components/` into subfolders; tests into `__tests__` folders. Moves and import paths only.
- [x] Reviewed; committed.
- [x] Split `App.css` into files next to the components.
- [x] Styles reviewed; committed.

### Privacy policy per platform (2026-12-23)
- [x] `/privacy` for the Mac app (the App Store URL), `/privacy-web` for the web version, with Cloudflare Web Analytics.
- [x] Reviewed; committed.
- [ ] Later: decide whether to keep Cloudflare Web Analytics; turning it off means updating `privacy-web.html`.

### File menu: Save, Save As, New tab ([plan](plans/2026-12-23-file-menu.md))
- [x] Web: Save / Save as… dialog (PNG, JPEG), New tab.
- [x] Mac: Save / Save As… with a Format menu.
- [x] Tests, docs.
- [x] Reviewed; committed.

### Web hosting on Cloudflare Pages ([plan](plans/2026-12-20-web-hosting.md))
- [x] Landing page repo `~/dc8/dc8-site` (GitHub `densolo/dc8-site`); deploy workflows; `_headers`.
- [x] User: Cloudflare zone, nameservers, Worker/Pages setup, secrets, custom domains; both sites live.
- [x] `favicon.ico` for both sites (Safari, bookmarks): paint-forever live (`7aadec5`); dc8-site committed (`eb31a80`), live once dc8.app is redeployed.

### Touch screens ([plan](plans/2026-12-20-touch.md))
- [x] Touch basics: no page zoom or long-press callout, one drawing pointer (`canvas/pointerFilter.ts`), Pencil palm rejection.
- [x] Two-finger pan and pinch zoom (2026-12-22).
- [x] Clipboard and Image fold in windows up to 960 px wide, so Edit colors fits an upright iPad (2026-12-22).
- [ ] Bigger grips for touch.
- [ ] Touch versions of right-click and Shift.
- [ ] Playwright touch tests; manual iPad pass.

### Playwright pointer tests ([plan](plans/2026-12-21-e2e-pointer.md))
- [x] `modules/paint-e2e`: Playwright on installed Chrome, canvas pointer cases, `just test-e2e`, CI step.
- [x] Local or live target (`E2E_BASE_URL`); `/version.json` and a wait for the new build; tests on the live site after each deploy; failure screenshots, traces and HTML report as run artifacts.
- [x] Reference pictures of every brush, shape and basic tool in each run (`tests/gallery.spec.ts`).

### Mac App Store app ([plan](plans/2026-12-21-mac-app-store.md))
- [x] Spike: `modules/paint-mac-desktop` (app, unit tests, UI tests), WKWebView + `app://` scheme handler serving `dist/`; WASM, IndexedDB, Web Locks, sessionStorage work (tests). Clipboard and speed still to try by hand.
- [x] Signing proof: archive, upload (4.0.0, 2026-12-21), TestFlight.
- [x] Bridge and menus: `window.paintDesktop`, File/Help hidden in the app, native File/Edit/Image/View/Help menus, pasteboard copy/paste, JS errors to the system log, ⌘ labels; tests on both sides.
- [x] Windows and launch restore: several windows, one picture each, all back after relaunch (plan: step 4).
- [x] Privacy manifest (2026-12-21); Mac unit and integration tests in CI (`ci.yml`, job `mac`, run by hand); App Store screenshots (`just app-store-screenshots` → `_docs/app-store/`).
- [x] Listing text (`_docs/app-store/listing.md`), App Store Connect fields; 4.0.0 (build 202612211356) submitted for review 2026-12-21.
- [ ] Release once approved (App Review, up to 48 h).

## Backlog

- [ ] App theme in Settings: Light, Dark, Use system setting. Move the colors written in the style files into variables first.
- [ ] Transparency, step 2: see-through colors (opacity slider, codes with alpha) ([plan](plans/2026-12-22-transparency.md)).
- [ ] Phones, next: Share, the text box with the on-screen keyboard, a phone held sideways ([plan](plans/2026-12-22-iphone-layout.md)).
- [ ] Windows and Linux app with the Tauri shell (`paint-desktop`): a `Platform` for it (menus, clipboard, windows, as `desktopPlatform.ts` does for the Mac), Windows/Linux bundle targets, CI builds.
- GitHub Pages copy (2026-12-21): app path-independent, `pages` and `e2e-pages` jobs in `deploy.yml`; goes live when the repo is public and Settings > Pages > Source is "GitHub Actions".

- [ ] Search: verify dc8.app in Google Search Console and Bing Webmaster Tools (DNS record in Cloudflare), submit the sitemap; list on AlternativeTo, Show HN, r/mac, Product Hunt (user's accounts).

- Claude skill for the page API (zip on the site, plugin in a public repo); headless MCP server on the WASM core for annotating images without a browser ([plan](plans/2026-12-20-agent-api.md), open questions).

- [ ] Playwright end-to-end tests, more: real reload, IndexedDB, Web Locks, two tabs (the pointer tests are in `modules/paint-e2e`).
- [ ] Tauri: native open/save dialogs and multiple windows (needs the dialog and window plugins; ask before adding).
- [ ] Shapes: Curve and Polygon (multi-click tools, `shapes/curve.rs`, `shapes/polygon.rs`); see the [shapes plan](plans/2026-12-20-shapes.md).
- [ ] Shapes: textured Outline and Fill (crayon, marker, oil, natural pencil, watercolor), reusing the brush code.
- [ ] Shapes: adjustment handles (Office's yellow diamonds: callout tail, corner radius, arrow head, star depth), beyond MS Paint ([plan](plans/2026-12-20-shape-handles.md), step 1).
- [ ] Shapes: rotation grip for any angle, with a frame that turns with the shape and Shift snapping to 15°, beyond MS Paint ([plan](plans/2026-12-20-shape-handles.md), step 2).

## Done

- 2027-01-01: With a selection the canvas grips are hidden, as in MS Paint, and the selection's grips work outside the canvas too: a pasted picture as large as the canvas scales instead of the canvas being cropped. A click on the gray area ends the selection. Selection grips show resize arrows, the selection itself the move arrow; so do a line's ends and the line.
- 2026-12-31: A canvas grip whose release goes elsewhere (another window, the screenshot tool) resizes as far as it was dragged; its frame stayed on screen and nothing was resized.
- 2026-12-24: Mac app: File > Open Recent ([plan](plans/2026-12-24-restore-pictures.md)).
- 2026-12-24: File > Restore closed picture, web and Mac: thumbnails of closed tabs' and windows' pictures from the last 7 days ([plan](plans/2026-12-24-restore-pictures.md)).
- 2026-12-24: The Mac app reopens only the windows that were open when it quit ([plan](plans/2026-12-24-restore-pictures.md)); its tests no longer write to the user's list of open pictures.
- 2026-12-24: Paste puts the image at the top-left of the visible area, not of the picture (`visibleCorner`).
- 2026-12-24: Dragging a large selection is smooth: rows instead of pixels in the core (`Bitmap::draw_scaled`), one redraw per frame, the image layer left alone, the frame drawn in the same frame as the pixels. A 2880 x 1800 paste went from 167 to 9 ms per move.
- 2026-12-24: Shortcuts take only the system's key (⌘ or Ctrl); N, W and R are the browser's; the help page names the visitor's key.
- 2026-12-22: Rulers, gridlines and the status bar stay as they were left, after a reload and in new tabs (`components/viewOptions.ts`, `localStorage`).
- 2026-12-22: Gridlines show at every zoom: spaced as in Windows 11 Paint (10 pixels at 100 %, 5 at 200-300 %, single pixels from 400 %, wider when zoomed out) (on a phone 5 pixels, single ones at 800 %), one device pixel thin (`gridStep` in `canvas/zoom.ts`).
- 2026-12-22: Every color chosen in Edit colors goes first in the custom row, palette colors too, and the row survives a reload (`components/customColors.ts`, per tab), and a phone's ribbon shows the two newest next to the color circle.
- 2026-12-22: Staging ([plan](plans/2026-12-22-staging.md)): pushes update `/staging/` on GitHub Pages; production needs the `production` input of the deploy workflow.
- 2026-12-22: Transparent pictures ([plan](plans/2026-12-22-transparency.md)): Color 1 or 2 can be transparent (Edit colors), every tool then clears; checkers show through.
- 2026-12-22: A Paint-style Edit colors window on every platform instead of the system picker (`EditColorsDialog.tsx`, `canvas/hsl.ts`): the palette, custom colors, and two tabs, a grid of 120 colors and a spectrum with color codes (HEX, RGB, HSL, HSV) to copy and paste. The picker of Samsung's browser starts at black whatever the color is.
- 2026-12-22: New pictures on a phone fill the screen at 50 % zoom instead of 800 × 600 (`canvas/pictureSize.ts`, e2e `phone.spec.ts`).
- 2026-12-22: The ribbon fits phones: up to 743 px wide it folds once more (Edit button, small Brushes / Shapes / Size buttons, 3 × 3 color grid with the color circle), keeping the MS Paint look ([plan](plans/2026-12-22-iphone-layout.md)); e2e `ribbon.spec.ts`.
- 2026-12-22: The iPad's home bar no longer covers the status bar (`viewport-fit=cover` and `safe-area-inset-bottom`).
- 2026-12-22: The color picker's icon no longer looks like the pencil (eyedropper with a solid bulb and a drop), and the status bar names the active tool with a hint, since touch screens have no tooltips (`toolInfo.ts`).
- 2026-12-22: iPad Safari no longer selects the page as text while drawing (long press, resting hand): `-webkit-user-select` in `App.css`, text fields stay selectable; checked in the iPad simulator.
- 2026-12-21: Line grips: a grip at each end of an editable line moves that end (Shift: 45°), dragging the line moves it whole, as in MS Paint ([plan](plans/2026-12-21-line-grips.md)); `Overlay.handles`, tests in `tests/line.rs` and e2e `line.spec.ts`.
- 2026-12-21: Text box grows downward as its text wraps (was clipped when stamped; found testing the TestFlight build): `fitTextBox` in `ui.ts`, e2e `text.spec.ts`.
- 2026-12-20: README screenshots (`scripts/readme-screenshots.mjs`), app icon in the title bar, Help page (`public/help.html`, ? button, F1), File > About, and a privacy policy (`public/privacy.html`).
- 2026-12-20: Anonymous error reports to our own Worker (`/api/errors`, Workers Logs), privacy policy updated; hidden `<h1>`, `<noscript>`, web app manifest; README notes the Swift original.
- 2026-12-20: SEO: titles and descriptions for real searches, canonical URLs, Open Graph preview image, JSON-LD `WebApplication`, sitemap and robots.txt, crawlable Help link.
- 2026-12-20: Agent discoverability: hidden note and meta tags in `index.html`, a `console.info` line, and a built-in short `help(topic?)`.

- **2026-12-20 Page API for AI agents** ([plan](plans/2026-12-20-agent-api.md)): `window.paintForever` (`src/agent/agentApi.ts`, 9 tests), docs `public/api.md`, `public/llms.txt`.
- **2026-12-20 Compose workflow tests**: paste → scale → annotate → copy (`tests/compose.rs`, `components/commands.test.ts`, a reload replay in `recovery.test.ts`). Fixed: Copy right after a paste, move or grip resize copied nothing (it committed the floating image first).
- **2026-12-20 Shapes** ([plan](plans/2026-12-20-shapes.md)): shared `tools/frame.rs`; `tools/shapes/` with one geometry file per box shape (18) and the line; editable in a frame, Outline and Fill (none or solid, mitered thick outlines), Shift, rotate and flip; Shapes gallery that folds into a button in narrow windows; the autosaver waits for uncommitted tool work. Also the IDEA run configurations on the Just plugin. Commit `aaa4237`.
- **2026-12-20 Ribbon polish**: large Size button, top-aligned ribbon buttons, color slot padding. Commit `9d3c8c9`.
- **2026-12-20 Brush picker with stroke previews** ([plan](plans/2026-12-20-brush-picker.md)): `brush_sample` in the core, a 3 x 3 grid of samples, big Select and Brushes buttons open their menus, app icon and favicons, desktop identifier `app.dc8.paintforever.v4`. Commits `0e40bdb`, `586c480`.
- **2026-12-20 Port the rest of the Swift app** ([plan](plans/2026-12-20-full-port.md)): every tool, brushes, image operations, behavior tests modeled on `PaintDriver`, the MS Paint ribbon and workspace, files and clipboard. Commit `412e34c`.
- **2026-12-20 Undo history in the web layer, and reload recovery** ([plan](plans/2026-12-19-reload-recovery.md)): JS `History`, IndexedDB snapshots with the call-log tail, Vitest with the real WASM. Commit `cbe9a7b`.
- **2026-12-19 Phase 2: core design in Rust** ([plan](plans/2026-12-19-core-design.md)): document and preview layer, `Tool` trait, stroke API, undo by changed regions, version and dirty tracking; Rust pinned to 1.100.1. Commits `2008203`, `616636f`, `8661b31`, `b6b33f6`.

### 2026-11-16: Phase 0, groundwork (`a3c4b8c`)
- `CLAUDE.md`, `_docs/tasks.md`, and the [port plan](plans/2026-11-14-port-plan.md).
- Installed `cargo-watch`. `just test`, `just build-web` and `just dev` pass; `just build-desktop` builds the `.app` (the DMG step failed once, then passed).
- GitHub repo `densolo/paint-forever-v4` with CI (Rust fmt/clippy/tests, WASM and web build, lint). Added `Canvas::is_empty` for clippy.
- Decisions (confirmed 2026-12-19): undo by changed regions; Rust-native tests as the main spec, with a few Playwright end-to-end tests later.
