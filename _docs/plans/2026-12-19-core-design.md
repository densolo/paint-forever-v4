# Phase 2: core design in Rust

## Prompt
Start phase 2 of the [port plan](2026-11-14-port-plan.md): settle the core design of `paint-wasm` before adding features. Specifically:
- **Document and preview layer.** A committed image, plus a separate layer for the work in progress.
- **`Tool` trait**, modeled on the Swift `BaseInstrument` protocol:
  - pointer down/move/up in image coordinates;
  - a preview vs. a committed result;
  - `has_drawing` / `clean`;
  - the `switchInstrument` → `InstrumentUtils.persistInstrument` lifecycle.
- **JS API:** `begin_stroke` / `add_point` / `end_stroke` / `cancel`, and `undo` / `redo`, plus a version counter and a dirty rectangle, so React redraws only when something changed.
- **Undo by changed regions**, instead of the Swift app's 10 full-image snapshots (`LimitedUndoManager`).

Decisions confirmed on 2026-12-19:
- undo stores changed regions; it does not replay an action log;
- Rust-native tests are the main spec, with a few Playwright end-to-end tests later.

Today `modules/paint-wasm/src/lib.rs` has a single `Canvas` with `stroke` (one round dab) and `flood_fill`, both writing straight into the buffer with no undo. `paint-web` calls them on every pointer event and copies the whole buffer through `putImageData` after each one.

## Context: what the Swift app does
- `ContentModel` holds `image: CGImage` and the active `instrument`. `CanvasView.draw` draws `model.image`, then `instrument.draw(ctx)` on top, every frame.
- `switchInstrument(new)`: if `instrument.hasDrawing()`, it calls `persistInstrument`, then `clean()` on the old instrument and `setupModel` on the new one.
- `persistInstrument`: copy the image → `instrument.drawToImage(ctx)` (defaults to `draw`) → `registerUndo()` (snapshots the whole image) → `replaceImage`.
- Stroke tools commit on `mouseUp` by switching to a fresh instance of themselves, so one stroke is one undo step.
- Frames, grips and cursors are drawn in screen coordinates (`drawOutside`), not into the image.

## Design

### Pixels and layers (`bitmap.rs`, `layer.rs`, `geom.rs`, `color.rs`)
- `Bitmap`: width, height, and RGBA bytes (unpremultiplied, top-left origin). Helpers: get/set a pixel, fill a rect, copy a rect out, swap a rect with a buffer, and blend another bitmap over it ("source over", unpremultiplied) inside a rect.
- `Rect` (integer, `x, y, w, h`) with `union`, `intersect` and clipping to the image. `Point` is `f64`, because pointer positions are fractional once zoom exists.
- `Layer` = a `Bitmap` plus two rectangles:
  - `content`: what has been painted since the last clear. This is the region a commit blends and the undo step stores;
  - `damage`: what changed since the display last read it.

### Document (`document.rs`)
The `Document` owns:
- `image: Layer`, the committed picture (opaque, white at start);
- `preview: Layer`, transparent, holding the tool's work in progress;
- the active tool (`Box<dyn Tool>`), the settings (primary and secondary colors, thickness), the history, a `version: u32`, and a pending dirty rectangle.

**Display:** JS stacks two `<canvas>` elements, the image below and the preview above. The browser composites the preview's transparency, so Rust never builds a combined buffer, and a large image needs 2 buffers instead of 3.

**Commit** (`persistInstrument`):
1. Call `tool.finish(ctx)`. This is the hook for a committed result that differs from the preview, like Swift's `drawToImage`. It does nothing by default.
2. Take `rect = preview.content`.
3. Save the image's pixels in `rect`.
4. Blend the preview over the image in `rect`.
5. Clear the preview, push an undo step, clear the redo stack.

**Lifecycle:**
- `set_tool(id)` commits the old tool if `has_drawing()`, then calls `clean()` on it (`switchInstrument`).
- `pointer_up` returns `Outcome::Commit` or `Outcome::Keep`. Stroke tools return `Commit`, so one stroke is one undo step. Future tools such as a selection return `Keep` and commit on a tool switch or on a click outside.
- `cancel()` clears the preview and calls `clean()`. Nothing reaches the image or the history.

**Change tracking:**
- Every visible change unions its rectangle into the pending dirty rectangle and bumps `version`.
- `take_dirty()` returns that rectangle and resets it. Each frame, JS checks `version`, and on a change it redraws only that rectangle on both canvases.

### Tool trait (`tools/mod.rs`)
```rust
pub trait Tool {
    fn pointer_down(&mut self, ctx: &mut ToolContext, p: Point, button: Button);
    fn pointer_move(&mut self, ctx: &mut ToolContext, p: Point);
    fn pointer_up(&mut self, ctx: &mut ToolContext, p: Point) -> Outcome;
    fn finish(&mut self, _ctx: &mut ToolContext) {}
    fn has_drawing(&self) -> bool;
    fn clean(&mut self);
}
```
- `ToolContext` lends the tool the committed image (read-only), the preview (writable, with damage tracking) and the settings, including `color(button)`: primary for the left button, secondary for the right.
- Every method gets image coordinates. UI chrome (Swift's `drawOutside`, cursors) stays in the web layer.
- Tools in this phase only exercise the design. `Dab` keeps today's behavior (one round dab per point, diameter = thickness). `Fill` keeps today's 4-way flood fill, but now paints into the preview and commits as one undo step. The real pencil, with points joined by lines, is phase 4.

### History (`history.rs`)

> **Revised 2026-12-19:** the undo stacks moved to the web layer (`paint-web/src/canvas/history.ts`). Rust keeps the commit and applying patches. See [2026-12-19-reload-recovery](2026-12-19-reload-recovery.md).

- A step is `{ rect, pixels }`: the pixels that `rect` held before the commit.
- **Undo** swaps `pixels` with the image's pixels in `rect`, so the step now holds the "after" pixels, and moves it to the redo stack. **Redo** does the same swap back. One buffer per step serves both directions.
- History is limited by a **memory budget** (default 128 MiB) rather than a step count. The oldest steps are dropped first, unlike the Swift app, which clears all history on overflow. The newest step is always kept, even if it alone exceeds the budget.
- Undo or redo during a gesture cancels the gesture first. A tool that holds an uncommitted drawing between gestures (a future selection) is committed first, so undo removes it.

### JS API (`wasm_api/`, a thin `#[wasm_bindgen]` layer)
`Editor`:
- `new(width, height)`
- `set_tool(ToolId)`, `set_primary_color(r, g, b)`, `set_secondary_color(r, g, b)`, `set_thickness(n)`
- `begin_stroke(x, y, button)`, `add_point(x, y)`, `end_stroke(x, y)`, `cancel()`
- `undo()` / `redo()` → `bool`, `can_undo()` / `can_redo()`
- `version()`, `take_dirty()` → `[x, y, w, h]`, or an empty array when nothing changed
- `width()`, `height()`, `image_ptr()`, `preview_ptr()`, `byte_len()`

`Canvas`, with its `stroke` and `flood_fill`, is removed.

### Web (`paint-web`)
- `engine.ts` wraps `Editor`. A `requestAnimationFrame` loop compares `version()`, then puts only the dirty rectangle on each canvas: `putImageData(imageData, 0, 0, x, y, w, h)` with an `ImageData` built directly over a fresh view of WASM memory, with no copy. The view is never cached.
- `PaintCanvas.tsx`: pointer down/move/up/cancel → `begin_stroke` / `add_point` / `end_stroke` / `cancel`, with the right button for the secondary color. The two canvases are stacked.
- `Toolbar.tsx`: tool buttons (dab, fill), the primary color, the size, and undo/redo. Ctrl/Cmd+Z undoes; Ctrl+Y and Shift+Cmd+Z redo.
- **Dev reload:** `engine.ts` keeps its `sessionStorage` replay, but it now records API calls (tool, colors, thickness, stroke points, undo/redo) instead of `stroke` / `flood_fill`. This also rebuilds the undo history after a WASM rebuild. It is a dev convenience only. A PNG snapshot can replace it once open/save exists.

## Steps
1. Fix the CI trigger: the workflow watches `main`, but the repo's branch is `master`.
2. Write the core modules (`geom`, `color`, `bitmap`, `history`, `tools`, `document`) with native tests.
3. Write the `wasm_api` `Editor` and remove `Canvas`.
4. Rewrite `engine.ts`, `PaintCanvas.tsx` and `Toolbar.tsx` on the new API.
5. Run `just test` and `just build-web`, plus clippy and fmt, and try it in the browser.

## Tests (native, in `paint-wasm`)
- **Bitmap:** blending, rect copy and swap, clipping.
- **Document:**
  - a stroke stays in the preview until `end_stroke`, then lands in the image;
  - `cancel` leaves the image and the history untouched;
  - one stroke is one undo step;
  - undo/redo restores the exact pixels;
  - a new commit clears the redo stack;
  - `set_tool` commits pending work;
  - right-button strokes use the secondary color;
  - fill as one step, and fill on the same color adds no step.
- **History:** the step holds only the changed rectangle; the budget drops the oldest steps and keeps the newest.
- **Change tracking:** `version` bumps only on visible changes; `take_dirty` covers the change and then returns nothing.

The full `PaintDriver`-style harness is phase 3. These tests use a few local helpers.

## Open questions
- **Blending:** a commit always blends "source over". A tool that must replace pixels, such as an eraser to transparency, would need a commit mode. MS Paint images are opaque, so this can wait.
- **Budget:** 128 MiB is a starting value. Revisit it once large images and Tauri memory limits are measured.

## Outcome (2026-12-19)
- Built as designed. 30 native tests in `paint-wasm` cover the bitmap, history, tools and document behavior listed above. Clippy and fmt are clean, and the web build type-checks.
- Checked in the browser: dab strokes, fill, undo with Cmd+Z, and rebuilding the drawing after a reload.
- **Finding: dev reload ran two engines.** `just dev` rebuilds the WASM at startup, and every rebuild makes Vite re-run `engine.ts`. React Fast Refresh then updated the components in place against a second engine instance, so pointer events reached one editor while the canvases showed another (the canvas stayed blank). `engine.ts` now accepts its own hot update by flushing the call log and reloading the page. A WASM rebuild was checked to keep the drawing and its undo history.

