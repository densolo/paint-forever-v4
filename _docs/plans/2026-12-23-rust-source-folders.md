# paint-wasm source folders

## Prompt
Regroup the Rust core (`modules/paint-wasm/src`) in line with the web part's folders, and split its three long files: `document.rs` (660 lines), `tools/shapes/mod.rs` (598) and `tools/brush/mod.rs` (514). Code only moves; the app behaves the same.

## Approach
1. **Move** (import paths only): `bitmap`, `layer`, `color`, `geom`, `raster` and `ops` into `pixels/` (the web's `canvas/pixels/`); `document.rs` and `patch.rs` into `document/` (the web's `canvas/engine/`). No `canvas/` folder: the whole crate is the canvas.
2. **Split**:
   - `document/`: `mod.rs` keeps the struct, read access and the shared internals (commit, replace the image, damage); `settings.rs`, `gestures.rs`, `selection.rs`, `image_ops.rs`, `patches.rs` each hold an `impl Document` block.
   - `tools/shapes/`: `mod.rs` keeps the list of shapes; `geometry.rs` (helpers for the shape files), `render.rs` (fill and outline), `tool.rs` (`ShapeTool`).
   - `tools/brush/`: `mod.rs` keeps the tool; `style.rs`, `stroke.rs`, `rng.rs`.
   - `sample.rs` becomes `samples/brush_sample.rs`.

Left alone: `selection.rs` (one tool), `wasm_api/editor.rs` (a flat list of thin calls), and the `_tests.rs` files, which stay beside the module they test.

## Testing
All Rust tests with the same count, clippy, rustfmt, the wasm build with the web tests, and the brush and shape picture sheets compared byte for byte.
