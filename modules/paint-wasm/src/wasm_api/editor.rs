//! `Editor`: the object JS creates and calls, wrapping one `Document`.

use wasm_bindgen::prelude::*;

use super::button::button_from_js;
use super::patch::{core_patch, Patch};
use super::tool::{Brush, Rotation, Shape, Tool};
use crate::document::Document;
use crate::pixels::bitmap::Bitmap;
use crate::pixels::color::Rgba;
use crate::pixels::geom::{Point, Rect};
use crate::tools::{Button, Event, ShapeKind, ShapePaint};

#[wasm_bindgen]
pub struct Editor {
    doc: Document,
}

#[wasm_bindgen]
impl Editor {
    #[wasm_bindgen(constructor)]
    pub fn new(width: u32, height: u32) -> Editor {
        console_error_panic_hook::set_once();
        Editor {
            doc: Document::new(width, height),
        }
    }

    pub fn width(&self) -> u32 {
        self.doc.width()
    }

    pub fn height(&self) -> u32 {
        self.doc.height()
    }

    /// Size in bytes of each layer (width × height × 4).
    pub fn byte_len(&self) -> usize {
        self.doc.image().data().len()
    }

    /// The committed image: RGBA, unpremultiplied, top-left origin. The
    /// pointer changes when the image size changes; read it every time.
    pub fn image_ptr(&self) -> *const u8 {
        self.doc.image().data().as_ptr()
    }

    /// The work in progress: RGBA, transparent where untouched.
    pub fn preview_ptr(&self) -> *const u8 {
        self.doc.preview().data().as_ptr()
    }

    /// The image's pixels in a rectangle inside it, without what the work in
    /// progress clears (drawing with the transparent color); empty while it
    /// clears nothing, and the image shows as it is.
    pub fn cut_image(&self, x: i32, y: i32, w: i32, h: i32) -> Vec<u8> {
        Rect::new(x, y, w, h)
            .and_then(|rect| self.doc.cut_image(rect))
            .map_or_else(Vec::new, Bitmap::into_data)
    }

    // --- Settings ------------------------------------------------------------

    pub fn set_tool(&mut self, tool: Tool) {
        self.doc.set_tool(tool.into());
    }

    /// `a` is 255, or 0 for the transparent color, which clears.
    pub fn set_primary_color(&mut self, r: u8, g: u8, b: u8, a: u8) {
        self.doc.set_primary(Rgba([r, g, b, a]));
    }

    pub fn set_secondary_color(&mut self, r: u8, g: u8, b: u8, a: u8) {
        self.doc.set_secondary(Rgba([r, g, b, a]));
    }

    pub fn set_line_thickness(&mut self, thickness: u32) {
        self.doc.set_line_thickness(thickness);
    }

    pub fn set_eraser_thickness(&mut self, thickness: u32) {
        self.doc.set_eraser_thickness(thickness);
    }

    pub fn set_brush_thickness(&mut self, thickness: u32) {
        self.doc.set_brush_thickness(thickness);
    }

    pub fn set_brush(&mut self, brush: Brush) {
        self.doc.set_brush(brush.into());
    }

    /// The brush size after `set_brush` (it may have changed).
    pub fn brush_thickness(&self) -> u32 {
        self.doc.settings().brush_thickness
    }

    pub fn set_transparent_selection(&mut self, on: bool) {
        self.doc.set_transparent_selection(on);
    }

    pub fn set_shape(&mut self, shape: Shape) {
        self.doc.set_shape(ShapeKind::from(shape));
    }

    /// Outline menu: solid (true) or no outline.
    pub fn set_shape_outline(&mut self, solid: bool) {
        self.doc.set_shape_outline(if solid {
            ShapePaint::Solid
        } else {
            ShapePaint::None
        });
    }

    /// Fill menu: solid (true) or no fill.
    pub fn set_shape_fill(&mut self, solid: bool) {
        self.doc.set_shape_fill(if solid {
            ShapePaint::Solid
        } else {
            ShapePaint::None
        });
    }

    pub fn set_shift(&mut self, on: bool) {
        self.doc.set_shift(on);
    }

    /// Image pixels per screen pixel (1 / zoom), so grips keep their size
    /// on screen.
    pub fn set_screen_scale(&mut self, scale: f64) {
        self.doc.set_screen_scale(scale);
    }

    // --- Gestures ------------------------------------------------------------

    /// Starts a gesture at (x, y) in image coordinates. `button` is
    /// `PointerEvent.button`.
    pub fn begin_stroke(&mut self, x: f64, y: f64, button: u8) {
        self.doc
            .begin_stroke(Point::new(x, y), button_from_js(button));
    }

    pub fn add_point(&mut self, x: f64, y: f64) {
        self.doc.add_point(Point::new(x, y));
    }

    pub fn end_stroke(&mut self, x: f64, y: f64) {
        self.doc.end_stroke(Point::new(x, y));
    }

    /// Lets the tool act while the button is held still (the airbrush).
    pub fn tick(&mut self) {
        self.doc.tick();
    }

    pub fn cancel(&mut self) {
        self.doc.cancel();
    }

    /// True between `begin_stroke` and `end_stroke` / `cancel`.
    pub fn in_gesture(&self) -> bool {
        self.doc.in_gesture()
    }

    /// True while a stroke is in progress or the tool holds work that is
    /// not committed yet (an editable shape or line, a moved selection).
    pub fn has_pending_work(&self) -> bool {
        self.doc.has_pending_work()
    }

    /// Changes whenever `overlay` may return something new.
    pub fn overlay_version(&self) -> u32 {
        self.doc.overlay_version()
    }

    /// What to draw over the canvas for the active tool, flattened:
    /// `[has_frame, x, y, w, h, grips, has_size, size_w, size_h, n, x0, y0, ..., m, hx0, hy0, ...]`
    /// with a free-form outline of `n` points, then `m` grips centered on
    /// points (an editable line's ends).
    pub fn overlay(&self) -> Vec<f64> {
        let o = self.doc.overlay();
        let mut out = Vec::with_capacity(10 + o.outline.len() * 2);
        match o.frame {
            Some(f) => out.extend([1.0, f.x, f.y, f.w, f.h]),
            None => out.extend([0.0, 0.0, 0.0, 0.0, 0.0]),
        }
        out.push(if o.grips { 1.0 } else { 0.0 });
        match o.size {
            Some((w, h)) => out.extend([1.0, w, h]),
            None => out.extend([0.0, 0.0, 0.0]),
        }
        out.push(o.outline.len() as f64);
        for p in o.outline {
            out.extend([p.x, p.y]);
        }
        out.push(o.handles.len() as f64);
        for p in o.handles {
            out.extend([p.x, p.y]);
        }
        out
    }

    /// Colors picked since the last call, flattened as
    /// `[r, g, b, a, button, ...]` (button 2 = secondary).
    pub fn take_picked_colors(&mut self) -> Vec<u8> {
        let mut out = Vec::new();
        for event in self.doc.take_events() {
            match event {
                Event::ColorPicked { color, button } => {
                    let b = if button == Button::Secondary { 2 } else { 0 };
                    out.extend(color.0);
                    out.push(b);
                }
            }
        }
        out
    }

    // --- Selection and image commands ----------------------------------------

    pub fn has_selection(&mut self) -> bool {
        self.doc.has_selection()
    }

    pub fn select_all(&mut self) {
        self.doc.select_all();
    }

    pub fn delete_selection(&mut self) {
        self.doc.delete_selection();
    }

    pub fn crop(&mut self) {
        self.doc.crop();
    }

    /// The size of the selected pixels as `[w, h]`, or an empty array. Call
    /// it before `copy_selection`.
    pub fn selection_size(&mut self) -> Vec<u32> {
        match self.doc.copy_selection() {
            Some(b) => vec![b.width(), b.height()],
            None => Vec::new(),
        }
    }

    /// The selected pixels (RGBA rows), or an empty array.
    pub fn copy_selection(&mut self) -> Vec<u8> {
        self.doc
            .copy_selection()
            .map(Bitmap::into_data)
            .unwrap_or_default()
    }

    /// Places pixels as a floating selection with its top-left at (x, y).
    pub fn paste(
        &mut self,
        x: f64,
        y: f64,
        w: u32,
        h: u32,
        pixels: Vec<u8>,
    ) -> Result<(), JsError> {
        let bitmap =
            Bitmap::from_data(w, h, pixels).ok_or_else(|| JsError::new("wrong pixel count"))?;
        self.doc.paste(bitmap, Point::new(x, y));
        Ok(())
    }

    /// Blends pixels into the image at (x, y) as one undo step (text).
    pub fn stamp(
        &mut self,
        x: i32,
        y: i32,
        w: i32,
        h: i32,
        pixels: Vec<u8>,
    ) -> Result<(), JsError> {
        let rect = Rect::new(x, y, w, h).ok_or_else(|| JsError::new("empty stamp"))?;
        Ok(self.doc.stamp(rect, &pixels)?)
    }

    pub fn rotate(&mut self, rotation: Rotation) {
        self.doc.rotate(rotation.into());
    }

    pub fn resize(&mut self, width: u32, height: u32) {
        self.doc.resize(width, height);
    }

    pub fn skew(&mut self, horizontal: f64, vertical: f64) {
        self.doc.skew(horizontal, vertical);
    }

    pub fn set_canvas_size(&mut self, width: u32, height: u32) {
        self.doc.set_canvas_size(width, height);
    }

    /// Replaces the document with an image (File > Open, File > New). No
    /// patch is produced; start a new history.
    pub fn load_image(&mut self, width: u32, height: u32, pixels: Vec<u8>) -> Result<(), JsError> {
        let bitmap = Bitmap::from_data(width, height, pixels)
            .ok_or_else(|| JsError::new("wrong pixel count"))?;
        self.doc.load_image(bitmap);
        Ok(())
    }

    // --- History primitives (the history itself lives in JS) ---------------

    /// Cancels a gesture in progress and commits a tool's pending work.
    /// Call before undo or redo, then drain `take_patch`.
    pub fn settle(&mut self) {
        self.doc.settle();
    }

    /// The oldest commit patch not yet taken, or `undefined`. Drain it after
    /// every action.
    pub fn take_patch(&mut self) -> Option<Patch> {
        self.doc.take_patch().map(Patch::from)
    }

    /// Swaps a patch's pixels into the image (undo or redo) and returns the
    /// pixels it replaced, which revert it. For a whole-image patch the
    /// returned pixels are the previous image, of size `width()` × `height()`
    /// as they were before the call.
    pub fn apply_patch(
        &mut self,
        x: i32,
        y: i32,
        w: i32,
        h: i32,
        whole: bool,
        pixels: Vec<u8>,
    ) -> Result<Vec<u8>, JsError> {
        let patch =
            core_patch(x, y, w, h, whole, pixels).ok_or_else(|| JsError::new("empty patch"))?;
        Ok(self.doc.apply_patch(patch)?.pixels)
    }

    // --- Persistence -------------------------------------------------------

    /// The image area changed by commits and patches since the last call, as
    /// `[x, y, w, h]`, or an empty array.
    pub fn take_image_changes(&mut self) -> Vec<i32> {
        rect_to_js(self.doc.take_image_changes())
    }

    /// Writes saved pixels into the image without creating a patch.
    pub fn write_image(
        &mut self,
        x: i32,
        y: i32,
        w: i32,
        h: i32,
        pixels: Vec<u8>,
    ) -> Result<(), JsError> {
        let patch =
            core_patch(x, y, w, h, false, pixels).ok_or_else(|| JsError::new("empty patch"))?;
        Ok(self.doc.write_image(&patch)?)
    }

    /// Bumped on every visible change. Compare it each frame to skip
    /// redraws when nothing changed.
    pub fn version(&self) -> u32 {
        self.doc.version()
    }

    /// The area changed since the last call, as `[x, y, w, h]`, or an empty
    /// array when nothing changed. Redraw that area of both layers.
    pub fn take_dirty(&mut self) -> Vec<i32> {
        rect_to_js(self.doc.take_dirty())
    }

    /// The part of it where the image layer changed, in the same form.
    pub fn take_image_dirty(&mut self) -> Vec<i32> {
        rect_to_js(self.doc.take_image_dirty())
    }
}

fn rect_to_js(rect: Option<Rect>) -> Vec<i32> {
    match rect {
        Some(r) => vec![r.x, r.y, r.w, r.h],
        None => Vec::new(),
    }
}
