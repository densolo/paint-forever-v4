//! Eraser: a square pen in the secondary color (Swift's `EraseInstrument`).
//! A click erases one square; a drag erases along the path. Commits on
//! pointer up.

use super::{paint, Button, Outcome, Tool, ToolContext};
use crate::pixels::geom::Point;
use crate::pixels::raster::square_segment;

#[derive(Default)]
pub struct EraserTool {
    last: Option<Point>,
}

impl EraserTool {
    fn segment_to(&mut self, ctx: &mut ToolContext, p: Point) {
        if let Some(last) = self.last {
            let size = ctx.settings.eraser_thickness;
            let color = ctx.settings.secondary;
            paint(ctx.preview, color, |plot| {
                square_segment(last, p, size, plot)
            });
            self.last = Some(p);
        }
    }
}

impl Tool for EraserTool {
    fn pointer_down(&mut self, ctx: &mut ToolContext, p: Point, _button: Button) {
        self.last = Some(p);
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
        self.last.is_some()
    }

    fn clean(&mut self) {
        self.last = None;
    }
}
