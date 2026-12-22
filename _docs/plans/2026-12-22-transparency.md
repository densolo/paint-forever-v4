# Transparency, step 1: see it and make it

## Prompt
Support transparent pictures. Show the transparent parts of the canvas on a checkered background, and let the user make parts of a picture transparent (eraser, Fill), start a transparent picture, and save it that way (PNG). See-through colors (an opacity slider, codes like `#ff800080`) are a later step 2.

## Context (current behavior)
- The core already stores alpha: `Bitmap` is RGBA, unpremultiplied, and `Rgba::over` handles a transparent destination. PNG open, save, copy and paste carry alpha too (`canvas/files.ts`).
- It is invisible: `.page` has a white background in `App.css`, so an opened PNG with transparent parts looks white, though it is saved with them.
- Nothing can remove pixels. Tools paint into the `preview` layer, and `Document::commit` blends it over the image with "source over", where a transparent color changes nothing. The core design left this open ("an eraser to transparency would need a commit mode").
- Colors are opaque all the way: `set_primary_color` / `set_secondary_color` take r, g, b; the call log stores `['secondary', r, g, b]`; `EngineState` has `#rrggbb` strings. The color picker drops alpha, so it reads a transparent pixel as black.
- White is hard-coded where a picture grows: `ops.rs` (`canvas_size`, `rotate`, `scale`, `skew`), `Document::new`, and `blankImage`.

## Approach
**A transparent color.** Color 1 or Color 2 can be "transparent" (`Rgba::TRANSPARENT`, `'transparent'` in `EngineState`). Whatever tool draws with it clears the pixels instead. Both slots, not only Color 2: Fill and the pencil use Color 1, and a touch screen has no right button to use Color 2.

**A `cutout` layer** in `Document`, next to `preview`: the coverage to remove from the image. A tool painting with the transparent color paints opaque black into `cutout` instead of the color into `preview` (one helper on `ToolContext` picks the layer), so every width, brush texture and soft edge works unchanged. Commit: take the patch over both layers' content, multiply the image's alpha by `1 - cutout alpha`, then blend `preview` over. Pixels that reach alpha 0 become `TRANSPARENT` (0, 0, 0, 0), so Fill's exact match sees one color. It needs two layers, not a commit mode, because a moved selection does both at once: it clears its old place and paints its new one. The layer is allocated on first use.

**Display.** The `Renderer` stays read-only. While `cutout` has content, it draws the image's dirty rectangle through a scratch canvas with `destination-out`; otherwise it draws as now. The checkers are the CSS background of `.page`, 8 px squares on screen at every zoom, never part of the picture.

| Feature | With Color 2 transparent (or the color it uses) |
|---|---|
| Eraser, pencil, line, brushes, airbrush | clear pixels; soft brush edges clear partly |
| Fill | clears the area of one color |
| Shapes | a transparent outline or fill clears; "no fill" still leaves what is below |
| Selection: move, cut, delete, crop | the vacated area becomes transparent |
| Larger canvas, skew | the new area is transparent, else white as now |
| Text | letters in a transparent Color 1 are drawn black; an opaque box with a transparent Color 2 has no background |
| Transparent selection | unchanged: clear pixels never cover what is below |

**Color picker**: a fully transparent pixel picks "transparent"; a partly transparent one picks its opaque color.

**Making it reachable**
- "Transparent", a checkered square, in the Edit colors window. The Color 1 and Color 2 squares show checkers when it is chosen. Not in the ribbon's palette, which stays Paint's.
- File > New transparent picture. File > New stays white, as in Paint. The Mac menu bar gets the item too (`AppCommands.swift`), with the next Mac build.
- `window.paintForever`: `'transparent'` as a color, and `newImage({ background: 'transparent' })`. Update `public/api.md` and `agent/help.ts` together.

**Compatibility.** The color calls get an optional alpha that defaults to 255, so call logs and snapshots saved before the update still open. Existing pictures don't change, except that parts that were already transparent now show checkers instead of white.

## Steps
1. **Show it**: the checkered background, and the color picker's alpha. Small, and useful alone for opened PNGs.
2. **Core**: `cutout`, commit, `ToolContext` helper, all tools, selection, crop and `ops.rs`; native tests.
3. **Web**: color type with alpha in `engine.ts` and the call log, renderer, Edit colors, swatches, File menu.
4. **Agent API, Mac menu, help page, docs** (`CLAUDE.md`, `design.md`).

Step 1 can go live alone; 2 and 3 go together.

## Testing
- **Native** (`PaintDriver`): each tool with the transparent color gives alpha 0 where it gave the color; a soft brush gives partial alpha; undo and redo restore the pixels; one stroke is one step; Fill on a cleared area; a moved selection clears its source and paints its destination; crop, skew and canvas growth with either color. All existing tests unchanged: with opaque colors nothing may differ.
- **Vitest**: an old call log without alpha replays; save, reload and restore keep transparent pixels and the transparent color.
- **Playwright**: erase, then read alpha 0 through `window.paintForever`; the canvas shows the hole *during* the stroke; a saved PNG has it; a transparent new picture.
- By eye: the checkers at 50 %, 100 % and 800 %, on a phone and in the Mac app.

## Risks
- Drawing speed while erasing: the scratch canvas is limited to the dirty rectangle. Measure an eraser stroke on a large picture (4000 × 3000).
- Memory: one more layer (as large as the image) once something is cleared.
- Some apps show a pasted transparent image on black. That is theirs; the clipboard PNG is correct.

## Decisions (2026-12-22)
- Either color can be transparent, not only Color 2.
- No menu item for a transparent new picture, in the ribbon or the Mac menu bar: Fill with the transparent color clears a new page in one tap. So `newImage` needs no option either.
- No opacity slider for now (step 2).

## Outcome (2026-12-22)
- Built differently from the plan's `cutout` layer: the preview `Layer` has a cut mask (one byte per pixel, allocated on first use) sharing its `content` and `damage`, so undo steps and redraws needed no change. `tools::plot_pixel` picks color or cut.
- The core computes what the image canvas shows during a cut (`Document::cut_image`), so the renderer needs no scratch canvas.
- A brush clears exactly as much as it would paint (tested against black on red for every style).
