# Brush picker with stroke previews

## Prompt
Replace the Brushes drop-down list in the ribbon (`components/Ribbon.tsx`, a `Dropdown` of nine `MenuItem`s named after the brush styles) with a popup that shows an example stroke for each brush, laid out as a grid.

## Approach
- **Previews from the real brushes.** A new core function, `sample::brush_sample(style, width, height, color)` in `modules/paint-wasm/src/sample.rs`, draws a wave-shaped stroke with that brush on a fresh `Document` and returns the image. The previews then always match what the brush paints, textures and airbrush spray included. The stroke uses the style's size nearest to a quarter of the tile height, so every brush fits its tile. A fresh document always starts the same random sequence, so a preview never changes between renders.
- **JS binding.** `wasm_api/brush_sample.rs` exports `brush_sample(brush, width, height, r, g, b) -> Vec<u8>` (RGBA); `Engine.brushSample` wraps it, with `Engine.brushSizes` next to it.
- **Popup.** `components/BrushPicker.tsx`: the large Brushes button opens a 3 × 3 grid of tiles, each a small canvas with the sample and the brush name under it; the current brush is highlighted. Clicking a tile selects the brush tool with that style and closes the popup; a click outside or Escape closes it (the existing `Dropdown`). Samples are drawn in Color 1 (black if Color 1 is too light to see on the white tile) and cached per color.

## Testing
- Rust unit tests (`sample_tests.rs`): every style paints inside the tile and leaves a margin, in the given color, and the same arguments give the same pixels.
- Browser check of the popup.
