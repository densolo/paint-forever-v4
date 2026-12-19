//! Tools: the Rust counterpart of the Swift `BaseInstrument` protocol.
//!
//! A tool receives pointer events in image coordinates and paints its work
//! in progress into the preview layer. The `Document` decides when that
//! work is committed into the image (see `Document::commit`):
//! - when `pointer_up` returns `Outcome::Commit` (stroke tools: one stroke
//!   is one undo step);
//! - when the user switches tools while `has_drawing()` is true (Swift's
//!   `switchInstrument` → `persistInstrument`).
//!
//! UI chrome (selection frames, grips, cursors; Swift's `drawOutside`) is
//! not drawn here: it belongs to the web layer, in screen coordinates.

mod dab;
mod fill;

pub use dab::{draw_disc, DabTool};
pub use fill::FillTool;

use crate::bitmap::Bitmap;
use crate::color::Rgba;
use crate::geom::Point;
use crate::layer::Layer;

/// The pointer button that started a gesture.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Button {
    /// Paints with the primary color.
    Primary,
    /// Paints with the secondary color (right button in MS Paint).
    Secondary,
}

/// What the document should do after `pointer_up`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Outcome {
    /// Commit the preview into the image as one undo step.
    Commit,
    /// Keep the preview; it is committed later (tool switch, click outside).
    Keep,
}

/// Tool settings shared by all tools.
#[derive(Clone, Debug, PartialEq)]
pub struct Settings {
    pub primary: Rgba,
    pub secondary: Rgba,
    /// Stroke thickness in image pixels (diameter).
    pub thickness: u32,
}

impl Default for Settings {
    fn default() -> Self {
        Settings {
            primary: Rgba::BLACK,
            secondary: Rgba::WHITE,
            thickness: 1,
        }
    }
}

impl Settings {
    pub fn color(&self, button: Button) -> Rgba {
        match button {
            Button::Primary => self.primary,
            Button::Secondary => self.secondary,
        }
    }
}

/// What a tool may see and change while handling an event.
pub struct ToolContext<'a> {
    /// The committed image, read-only.
    pub image: &'a Bitmap,
    /// The work in progress. Writes are tracked for commit, undo and redraw.
    pub preview: &'a mut Layer,
    pub settings: &'a Settings,
}

pub trait Tool {
    fn pointer_down(&mut self, ctx: &mut ToolContext, p: Point, button: Button);
    fn pointer_move(&mut self, ctx: &mut ToolContext, p: Point);
    fn pointer_up(&mut self, ctx: &mut ToolContext, p: Point) -> Outcome;

    /// Called right before a commit. A tool whose committed result differs
    /// from its preview redraws the preview here (Swift's `drawToImage`).
    fn finish(&mut self, _ctx: &mut ToolContext) {}

    /// Whether there is uncommitted work (Swift's `hasDrawing`).
    fn has_drawing(&self) -> bool;

    /// Forgets the gesture state. The document clears the preview itself.
    fn clean(&mut self);
}

/// The tools JS can select.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ToolId {
    Dab,
    Fill,
}

pub fn make_tool(id: ToolId) -> Box<dyn Tool> {
    match id {
        ToolId::Dab => Box::new(DabTool::default()),
        ToolId::Fill => Box::new(FillTool::default()),
    }
}
