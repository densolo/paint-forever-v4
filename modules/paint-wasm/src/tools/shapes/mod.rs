//! Shapes: the gallery of the ribbon's Shapes group.
//!
//! Every box shape is a small file with its geometry only: a `Shape` turns a
//! bounding box into closed paths. `ShapeTool` (`tool.rs`) does the rest for all of them,
//! as MS Paint does (the Swift app had no shapes; its `RectInstrument` was a
//! stub):
//! - Dragging draws the shape in a box; Shift keeps the box square.
//! - After release the shape stays editable in a frame with grips: drag
//!   inside to move it, drag a grip to resize it (Shift keeps the ratio on a
//!   corner). It is redrawn from its geometry, so it stays crisp.
//! - Image > Rotate turns or flips the editable shape (see
//!   `frame::Orientation`).
//! - A press outside the frame, a tool switch or a command commits it: one
//!   undo step per shape.
//! - The outline is drawn in the button's color with the line size, the fill
//!   in the other color. Each can be switched off. Everything stays inside
//!   the frame, and nothing is antialiased.
//!
//! The line has its own tool (`line.rs`) because it is drawn between two end
//! points, not in a box.

mod arrow_down;
mod arrow_left;
mod arrow_right;
mod arrow_up;
mod callout_cloud;
mod callout_oval;
mod callout_rounded;
mod diamond;
mod geometry;
mod hexagon;
mod line;
mod oval;
mod pentagon;
mod rectangle;
mod render;
mod right_triangle;
mod rounded_rectangle;
mod star4;
mod star5;
mod star6;
mod tool;
mod triangle;

pub use line::LineTool;
pub use tool::ShapeTool;

use crate::pixels::geom::{Point, RectF};

/// A shape's geometry.
pub trait Shape: Sync {
    /// The shape's closed paths for the box `r`, in image coordinates. Every
    /// point lies inside `r`; the last point connects back to the first.
    fn paths(&self, r: RectF) -> Vec<Vec<Point>>;
}

/// The box shapes, in the order of MS Paint's gallery.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ShapeKind {
    Oval,
    Rectangle,
    RoundedRectangle,
    Triangle,
    RightTriangle,
    Diamond,
    Pentagon,
    Hexagon,
    ArrowRight,
    ArrowLeft,
    ArrowUp,
    ArrowDown,
    Star4,
    Star5,
    Star6,
    CalloutRounded,
    CalloutOval,
    CalloutCloud,
}

impl ShapeKind {
    pub const ALL: [ShapeKind; 18] = [
        ShapeKind::Oval,
        ShapeKind::Rectangle,
        ShapeKind::RoundedRectangle,
        ShapeKind::Triangle,
        ShapeKind::RightTriangle,
        ShapeKind::Diamond,
        ShapeKind::Pentagon,
        ShapeKind::Hexagon,
        ShapeKind::ArrowRight,
        ShapeKind::ArrowLeft,
        ShapeKind::ArrowUp,
        ShapeKind::ArrowDown,
        ShapeKind::Star4,
        ShapeKind::Star5,
        ShapeKind::Star6,
        ShapeKind::CalloutRounded,
        ShapeKind::CalloutOval,
        ShapeKind::CalloutCloud,
    ];

    /// The shape's geometry.
    pub fn shape(self) -> &'static dyn Shape {
        match self {
            ShapeKind::Oval => &oval::Oval,
            ShapeKind::Rectangle => &rectangle::Rectangle,
            ShapeKind::RoundedRectangle => &rounded_rectangle::RoundedRectangle,
            ShapeKind::Triangle => &triangle::Triangle,
            ShapeKind::RightTriangle => &right_triangle::RightTriangle,
            ShapeKind::Diamond => &diamond::Diamond,
            ShapeKind::Pentagon => &pentagon::Pentagon,
            ShapeKind::Hexagon => &hexagon::Hexagon,
            ShapeKind::ArrowRight => &arrow_right::ArrowRight,
            ShapeKind::ArrowLeft => &arrow_left::ArrowLeft,
            ShapeKind::ArrowUp => &arrow_up::ArrowUp,
            ShapeKind::ArrowDown => &arrow_down::ArrowDown,
            ShapeKind::Star4 => &star4::Star4,
            ShapeKind::Star5 => &star5::Star5,
            ShapeKind::Star6 => &star6::Star6,
            ShapeKind::CalloutRounded => &callout_rounded::CalloutRounded,
            ShapeKind::CalloutOval => &callout_oval::CalloutOval,
            ShapeKind::CalloutCloud => &callout_cloud::CalloutCloud,
        }
    }
}

/// How the outline or the fill is painted (MS Paint's Outline and Fill
/// menus; the brush textures there are not implemented).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ShapePaint {
    None,
    Solid,
}

#[cfg(test)]
#[path = "mod_tests.rs"]
mod tests;
