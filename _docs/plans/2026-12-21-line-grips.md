# Line grips: move either end, or the whole line

## Prompt

The Line shape has no grips to adjust it after drawing, while the other shapes do (a frame with eight resize grips, editable until the next press outside). Add what MS Paint offers for a line that is still editable: a square grip at each end that moves that end, and dragging the line itself to move it. A press anywhere else commits the line, as today.

## Context

- `modules/paint-wasm/src/tools/shapes/line.rs` (`LineTool`): the line stays in the preview after release and is committed by the next press (`resets_at` returns `has_drawing()`) or a tool switch, one undo step per line. Its overlay only reports the size for the status bar.
- Swift's `LineInstrument` had no grips either, so this goes beyond the reference implementation (as the shape handles plan does). The Swift `LineToolTests` port in `tests/line.rs` stays as it is.
- Box shapes (`shapes/mod.rs`) do the same with `frame::match_grip` on a rectangle; grip sizes live in `frame.rs` (5 px squares, a few px of slack, in screen pixels times `screen_scale`).
- The web layer draws the overlay (`Workspace.tsx`) from `Editor.overlay()`, a flat `Vec<f64>` decoded by `Engine.overlay()`.

## Approach

1. `frame.rs`: `grip_hit(center, p, scale)`, the same hit area as the frame grips, for a grip centered on a point.
2. `Overlay.handles: Vec<Point>`: grips centered on points (the line's two ends). Encoded after the outline in `Editor.overlay()` as `[m, x0, y0, ...]`; `Engine.overlay()` reads it; `Workspace.tsx` draws them like the frame grips.
3. `LineTool`:
   - after release, `handles` = both ends;
   - a press on an end grip drags that end (Shift snaps it to 45° around the other end);
   - a press on the line (within half its width plus a few screen pixels) drags the whole line;
   - `resets_at` is true only away from the grips and the line, so a press elsewhere commits it and starts a new line;
   - each line, with all its adjustments, is still one undo step.
4. Tests: behavior tests in `tests/line.rs` (drag an end, drag the body, Shift on an end, a press elsewhere commits, one undo step, handles in the overlay), a unit test for `grip_hit`, and an e2e test in real input (`modules/paint-e2e`).

## Open questions

- Hover cursors (move / resize arrows) over the grips: the web layer shows a crosshair for every pixel tool today, shapes included. Left for a later change that does it for all frames.
