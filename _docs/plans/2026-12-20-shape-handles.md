# Shape handles: adjustment and rotation (future)

Status: planned, not started. Both go beyond MS Paint, which has only the
eight resize grips on an editable shape and rotates by quarter turns
(Image > Rotate).

## Prompt
Add Office-style handles to the editable shapes of the shape tool
(`ShapeTool` in `modules/paint-wasm/src/tools/shapes/`): **adjustment
handles** (the yellow diamonds of PowerPoint and Word) that change a shape's
own proportions, and a **rotation grip** that turns the shape to any angle.
Plan them now and keep them in the backlog for later.

## Context
- A shape stays geometry until it is committed: `Shape::paths(r)` gives
  closed paths for a box, and `ShapeTool` maps them through
  `frame::Orientation` and rasterizes them into the preview. So both
  features can change the geometry before rasterizing, with no resampling.
- `frame.rs` owns the grips (`Grip`, `match_grip`, `resize_or_move`), shared
  with the selection. The web layer draws the frame and grips from
  `Tool::overlay()` (`Overlay { frame, grips, outline, size }`).

## Step 1: adjustment handles
- `Shape` gets optional parameters: `fn handles(&self) -> &[Handle]` (each
  a name, a default value and how a drag maps to it) and
  `paths(r, params)`. Shapes without handles keep the default.
- Per shape, in its own file:
  - callouts: the tail tip (anywhere around the body, the most useful);
  - rounded rectangle and rounded callout: the corner radius;
  - arrows: the head length and the shaft width;
  - stars: the inner radius;
  - triangle: the apex position along the top edge.
- `ShapeTool` keeps the parameter values with the editable shape; a new
  `Grip::Adjust(i)` in `frame.rs` matches the handle positions first.
- `Overlay` gets `handles: Vec<Point>`; the web overlay draws them as
  yellow diamonds.
- Rotate and flip map the handle positions through the `Orientation` like
  the paths.

## Step 2: rotation grip
- `ShapeTool` keeps an `angle` with the frame. The paths are turned around
  the frame's center before rasterizing; the outline and fill stay crisp.
- The frame turns with the shape: `Overlay.frame` gets an `angle`, the web
  overlay rotates the frame and grips, and `match_grip` / `resize_or_move`
  work in the frame's own (unrotated) coordinates, so resizing a turned
  shape stretches it along its own axes.
- The grip sits above the top edge (Office's circular arrow). Shift snaps
  to 15°. The status bar shows the angle while dragging.
- Quarter turns from Image > Rotate keep composing with `Orientation`; a
  free angle is separate state, added after it.
- The committed shape is clipped to the image, like today.

## Testing
- Unit tests per shape: paths stay closed and inside the box for the
  handle's whole range; defaults reproduce today's shapes exactly.
- Behavior tests (`tests/shapes.rs`): dragging a handle changes the drawing
  and stays one undo step; rotation by 90° with the grip matches
  `Rotation::Right`; resize after rotate stretches along the shape's axes;
  Shift snaps the angle.
- The `SHAPE_SHEETS=1` sheet gets a row of adjusted and rotated shapes.

## Open questions
- Should the handles be on by default, or behind a setting that keeps
  strict MS Paint behavior?
- Do adjustment values persist as the next shape's defaults (Office does
  not), or reset for each new shape?
