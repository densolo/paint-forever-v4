//! Pencil: a hard, round-capped polyline in the button's color, as wide as
//! the line thickness (Swift's `PencilInstrument`). Every pointer position
//! is joined to the previous one, so fast strokes have no gaps. Commits on
//! pointer up: one stroke is one undo step.

use super::{paint, Button, Outcome, Tool, ToolContext};
use crate::pixels::color::Rgba;
use crate::pixels::geom::Point;
use crate::pixels::raster::hard_segment;

#[derive(Default)]
pub struct PencilTool {
    /// The color and last point of the stroke in progress.
    stroke: Option<(Rgba, Point)>,
}

impl PencilTool {
    fn segment_to(&mut self, ctx: &mut ToolContext, p: Point) {
        if let Some((color, last)) = self.stroke {
            let width = ctx.settings.line_thickness;
            paint(ctx.preview, color, |plot| {
                hard_segment(last, p, width, plot)
            });
            self.stroke = Some((color, p));
        }
    }
}

impl Tool for PencilTool {
    fn pointer_down(&mut self, ctx: &mut ToolContext, p: Point, button: Button) {
        self.stroke = Some((ctx.settings.color(button), p));
        self.segment_to(ctx, p);
    }

    fn pointer_move(&mut self, ctx: &mut ToolContext, p: Point) {
        self.segment_to(ctx, p);
    }

    fn pointer_up(&mut self, ctx: &mut ToolContext, p: Point) -> Outcome {
        self.segment_to(ctx, p);
        Outcome::Commit
    }

    fn has_drawing(&self) -> bool {
        self.stroke.is_some()
    }

    fn clean(&mut self) {
        self.stroke = None;
    }
}
