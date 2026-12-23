//! Tools: the Rust counterpart of the Swift `BaseInstrument` protocol.
//!
//! A tool receives pointer events in image coordinates and paints its work
//! in progress into the preview layer. The `Document` decides when that
//! work is committed into the image (see `Document::commit`):
//! - when `pointer_up` returns `Outcome::Commit` (stroke tools: one stroke
//!   is one undo step);
//! - when the user switches tools while `has_drawing()` is true (Swift's
//!   `switchInstrument` → `persistInstrument`);
//! - when a press lands where `resets_at` says the pending work is done
//!   (Swift's `isResetOutside`: a new line, a click outside a selection).
//!
//! UI chrome (selection frames, grips, cursors; Swift's `drawOutside`) is
//! not drawn here: tools describe it in `overlay`, and the web layer draws
//! it in screen coordinates.

pub mod brush;
mod eraser;
mod fill;
pub mod frame;
mod none;
mod pencil;
mod picker;
pub mod selection;
pub mod shapes;

pub use brush::{BrushStyle, BrushTool};
pub use eraser::EraserTool;
pub use fill::FillTool;
pub use none::NoTool;
pub use pencil::PencilTool;
pub use picker::PickerTool;
pub use selection::{SelectMode, SelectionTool};
pub use shapes::{LineTool, ShapeKind, ShapePaint, ShapeTool};

use crate::pixels::bitmap::Bitmap;
use crate::pixels::color::Rgba;
use crate::pixels::geom::{union_into, Point, Rect, RectF};
use crate::pixels::layer::Layer;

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

/// Tool settings, as in Swift's `ContentModel`.
#[derive(Clone, Debug, PartialEq)]
pub struct Settings {
    pub primary: Rgba,
    pub secondary: Rgba,
    /// Pencil and line width in pixels (Swift's `lineThickness`).
    pub line_thickness: u32,
    /// Eraser square size in pixels (`eraseThickness`).
    pub eraser_thickness: u32,
    /// Brush size in pixels (`brushThickness`).
    pub brush_thickness: u32,
    pub brush: BrushStyle,
    /// Secondary-colored pixels of a moved selection are see-through
    /// (`selectionTransparent`).
    pub transparent_selection: bool,
    /// Image pixels per screen pixel (1 / zoom). Grips and hit areas are
    /// defined in screen pixels, like Swift's `GripCursorExtra`.
    pub screen_scale: f64,
    /// The shape the shape tool draws next.
    pub shape: ShapeKind,
    /// Shape outline (button color, line size) and fill (other color).
    pub outline: ShapePaint,
    pub fill: ShapePaint,
    /// Shift is held: square shapes, 45° lines, kept ratios.
    pub shift: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Settings {
            primary: Rgba::BLACK,
            secondary: Rgba::WHITE,
            line_thickness: 1,
            eraser_thickness: 8,
            brush_thickness: 3,
            brush: BrushStyle::Brush,
            transparent_selection: false,
            screen_scale: 1.0,
            shape: ShapeKind::Rectangle,
            outline: ShapePaint::Solid,
            fill: ShapePaint::None,
            shift: false,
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

/// Things a tool reports that are not pixels.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Event {
    /// The color picker read a color (`button` is the one that clicked).
    ColorPicked { color: Rgba, button: Button },
}

/// What the web layer draws on top of the canvas for the active tool.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Overlay {
    /// A selection frame, in image coordinates.
    pub frame: Option<RectF>,
    /// Whether the frame has resize grips (a selection, not one being drawn).
    pub grips: bool,
    /// A free-form outline being drawn.
    pub outline: Vec<Point>,
    /// The size shown in the status bar (selection or shape being drawn).
    pub size: Option<(f64, f64)>,
    /// Grips centered on points (an editable line's two ends).
    pub handles: Vec<Point>,
}

/// What a tool may see and change while handling an event.
pub struct ToolContext<'a> {
    /// The committed image, read-only.
    pub image: &'a Bitmap,
    /// The work in progress. Writes are tracked for commit, undo and redraw.
    pub preview: &'a mut Layer,
    pub settings: &'a Settings,
    pub events: &'a mut Vec<Event>,
    /// A number that changes with every gesture, for tools that need
    /// randomness (the airbrush). Replaying the same calls gives the same
    /// pixels.
    pub seed: u64,
}

pub trait Tool {
    fn pointer_down(&mut self, ctx: &mut ToolContext, p: Point, button: Button);
    fn pointer_move(&mut self, ctx: &mut ToolContext, p: Point);
    fn pointer_up(&mut self, ctx: &mut ToolContext, p: Point) -> Outcome;

    /// Called regularly while the button is held (the airbrush keeps
    /// spraying in place).
    fn tick(&mut self, _ctx: &mut ToolContext) {}

    /// Called right before a commit. A tool whose committed result differs
    /// from its preview redraws the preview here (Swift's `drawToImage`).
    fn finish(&mut self, _ctx: &mut ToolContext) {}

    /// Redraws the preview after a settings change (colors, transparency).
    fn refresh(&mut self, _ctx: &mut ToolContext) {}

    /// Whether there is uncommitted work (Swift's `hasDrawing`).
    fn has_drawing(&self) -> bool;

    /// Whether a press at `p` ends the pending work (Swift's
    /// `isResetOutside`): the document commits it (or drops an unchanged
    /// selection) before the press.
    fn resets_at(&self, _p: Point, _settings: &Settings) -> bool {
        false
    }

    /// Forgets the gesture state. The document clears the preview itself.
    fn clean(&mut self);

    /// What the web layer should draw for this tool.
    fn overlay(&self) -> Overlay {
        Overlay::default()
    }

    /// The selection tool, for selection commands (delete, crop, copy...).
    fn as_selection(&mut self) -> Option<&mut SelectionTool> {
        None
    }

    /// The shape tool, when it is the active tool (Image > Rotate turns an
    /// editable shape).
    fn as_shape(&mut self) -> Option<&mut ShapeTool> {
        None
    }
}

/// The tools JS can select.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ToolId {
    Pencil,
    Eraser,
    Fill,
    Picker,
    Line,
    RectSelect,
    FreeSelect,
    Brush,
    /// The box shapes (`Settings::shape` says which).
    Shape,
    /// No pixel tool: zoom and text are handled by the web layer.
    None,
}

pub fn make_tool(id: ToolId) -> Box<dyn Tool> {
    match id {
        ToolId::Pencil => Box::new(PencilTool::default()),
        ToolId::Eraser => Box::new(EraserTool::default()),
        ToolId::Fill => Box::new(FillTool::default()),
        ToolId::Picker => Box::new(PickerTool),
        ToolId::Line => Box::new(LineTool::default()),
        ToolId::RectSelect => Box::new(SelectionTool::new(SelectMode::Rect)),
        ToolId::FreeSelect => Box::new(SelectionTool::new(SelectMode::FreeForm)),
        ToolId::Brush => Box::new(BrushTool::default()),
        ToolId::Shape => Box::new(ShapeTool::default()),
        ToolId::None => Box::new(NoTool),
    }
}

/// Writes one pixel of a tool's work into the preview: the color, or a cut
/// if the color is transparent. The caller marks the changed area.
pub fn plot_pixel(layer: &mut Layer, x: i32, y: i32, color: Rgba) -> bool {
    if color.is_transparent() {
        layer.cut(x, y, 255)
    } else {
        layer.bitmap_mut().set(x, y, color)
    }
}

/// Runs a rasterizer that plots pixels, writing them into `layer` in
/// `color`, and records the changed area once.
pub fn paint(layer: &mut Layer, color: Rgba, draw: impl FnOnce(&mut dyn FnMut(i32, i32))) {
    let mut bounds: Option<Rect> = None;
    let mut min_max: Option<(i32, i32, i32, i32)> = None;
    {
        let mut plot = |x: i32, y: i32| {
            if plot_pixel(layer, x, y, color) {
                min_max = Some(match min_max {
                    Some((x0, y0, x1, y1)) => (x0.min(x), y0.min(y), x1.max(x), y1.max(y)),
                    None => (x, y, x, y),
                });
            }
        };
        draw(&mut plot);
    }
    if let Some((x0, y0, x1, y1)) = min_max {
        union_into(&mut bounds, Rect::from_corners(x0, y0, x1 + 1, y1 + 1));
    }
    layer.mark(bounds);
}

#[cfg(test)]
#[path = "mod_tests.rs"]
mod tests;
