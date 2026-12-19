//! The JS API: a thin `wasm_bindgen` layer over `Document`.
//!
//! JS sends small actions and reads pixels through views on WASM memory
//! (`image_ptr` / `preview_ptr`, `byte_len` bytes each). The pointers stay
//! valid for the editor's lifetime, but `memory.grow()` detaches JS views,
//! so JS must build a fresh view on every read.

use wasm_bindgen::prelude::*;

use crate::color::Rgba;
use crate::document::Document;
use crate::geom::Point;
use crate::tools::{Button, ToolId};

/// Tools selectable from JS.
#[wasm_bindgen]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Tool {
    Dab = 0,
    Fill = 1,
}

impl From<Tool> for ToolId {
    fn from(tool: Tool) -> ToolId {
        match tool {
            Tool::Dab => ToolId::Dab,
            Tool::Fill => ToolId::Fill,
        }
    }
}

/// Maps `PointerEvent.button`: 2 (right) paints with the secondary color,
/// everything else with the primary color.
fn button_from_js(button: u8) -> Button {
    if button == 2 {
        Button::Secondary
    } else {
        Button::Primary
    }
}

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

    pub fn undo(&mut self) -> bool {
        self.doc.undo()
    }

    pub fn redo(&mut self) -> bool {
        self.doc.redo()
    }

    pub fn can_undo(&self) -> bool {
        self.doc.can_undo()
    }

    pub fn can_redo(&self) -> bool {
        self.doc.can_redo()
    }

    /// Bumped on every visible change. Compare it each frame to skip
    /// redraws when nothing changed.
    pub fn version(&self) -> u32 {
        self.doc.version()
    }

    /// The area changed since the last call, as `[x, y, w, h]`, or an empty
    /// array when nothing changed. Redraw that area of both layers.
    pub fn take_dirty(&mut self) -> Vec<i32> {
        match self.doc.take_dirty() {
            Some(r) => vec![r.x, r.y, r.w, r.h],
            None => Vec::new(),
        }
    }
}
