//! `Editor`: the object JS creates and calls, wrapping one `Document`.

use wasm_bindgen::prelude::*;

use super::button::button_from_js;
use super::patch::{core_patch, Patch};
use super::tool::Tool;
use crate::color::Rgba;
use crate::document::Document;
use crate::geom::{Point, Rect};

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

    /// The committed image: RGBA, unpremultiplied, top-left origin.
    pub fn image_ptr(&self) -> *const u8 {
        self.doc.image().data().as_ptr()
    }

    /// The work in progress: RGBA, transparent where untouched.
    pub fn preview_ptr(&self) -> *const u8 {
        self.doc.preview().data().as_ptr()
    }

    pub fn set_tool(&mut self, tool: Tool) {
        self.doc.set_tool(tool.into());
    }

    pub fn set_primary_color(&mut self, r: u8, g: u8, b: u8) {
        self.doc.set_primary(Rgba::rgb(r, g, b));
    }

    pub fn set_secondary_color(&mut self, r: u8, g: u8, b: u8) {
        self.doc.set_secondary(Rgba::rgb(r, g, b));
    }

    pub fn set_thickness(&mut self, thickness: u32) {
        self.doc.set_thickness(thickness);
    }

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

    pub fn cancel(&mut self) {
        self.doc.cancel();
    }

    /// True between `begin_stroke` and `end_stroke` / `cancel`.
    pub fn in_gesture(&self) -> bool {
        self.doc.in_gesture()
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
    /// pixels it replaced, which revert it.
    pub fn apply_patch(
        &mut self,
        x: i32,
        y: i32,
        w: i32,
        h: i32,
        pixels: Vec<u8>,
    ) -> Result<Vec<u8>, JsError> {
        let patch = core_patch(x, y, w, h, pixels).ok_or_else(|| JsError::new("empty patch"))?;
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
        let patch = core_patch(x, y, w, h, pixels).ok_or_else(|| JsError::new("empty patch"))?;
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
}

fn rect_to_js(rect: Option<Rect>) -> Vec<i32> {
    match rect {
        Some(r) => vec![r.x, r.y, r.w, r.h],
        None => Vec::new(),
    }
}
