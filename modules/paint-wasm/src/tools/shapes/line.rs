//! Line: one straight segment from the press to the release, in the
//! button's color and the line thickness (Swift's `LineInstrument`). It
//! stays in the preview after release and is committed by the next press
//! or a tool switch, so each line is one undo step. Shift snaps it to the
//! nearest multiple of 45°, as in MS Paint.

use crate::color::Rgba;
use crate::geom::Point;
use crate::raster::hard_segment;
use crate::tools::{paint, Button, Outcome, Overlay, Settings, Tool, ToolContext};

#[derive(Default)]
pub struct LineTool {
    start: Option<(Point, Rgba)>,
    end: Option<Point>,
}

impl LineTool {
    fn redraw(&mut self, ctx: &mut ToolContext) {
        ctx.preview.clear();
        if let (Some((a, color)), Some(b)) = (self.start, self.end) {
            let width = ctx.settings.line_thickness;
            paint(ctx.preview, color, |plot| hard_segment(a, b, width, plot));
        }
    }
}

impl Tool for LineTool {
    fn pointer_down(&mut self, ctx: &mut ToolContext, p: Point, button: Button) {
        self.start = Some((p, ctx.settings.color(button)));
        self.end = None;
        self.redraw(ctx);
    }

    fn pointer_move(&mut self, ctx: &mut ToolContext, p: Point) {
        if let Some((a, _)) = self.start {
            self.end = Some(if ctx.settings.shift { snap_45(a, p) } else { p });
            self.redraw(ctx);
        }
    }

    fn pointer_up(&mut self, ctx: &mut ToolContext, p: Point) -> Outcome {
        self.pointer_move(ctx, p);
        Outcome::Keep
    }

    fn refresh(&mut self, ctx: &mut ToolContext) {
        self.redraw(ctx);
    }

    fn has_drawing(&self) -> bool {
        self.start.is_some() && self.end.is_some()
    }

    fn resets_at(&self, _p: Point, _settings: &Settings) -> bool {
        self.has_drawing()
    }

    fn clean(&mut self) {
        self.start = None;
        self.end = None;
    }

    fn overlay(&self) -> Overlay {
        let size = match (self.start, self.end) {
            (Some((a, _)), Some(b)) => Some(((b.x - a.x).abs(), (b.y - a.y).abs())),
            _ => None,
        };
        Overlay {
            size,
            ..Overlay::default()
        }
    }
}

/// `p` moved onto the nearest line through `a` at a multiple of 45°,
/// keeping its distance along that line.
fn snap_45(a: Point, p: Point) -> Point {
    let (dx, dy) = (p.x - a.x, p.y - a.y);
    let step = std::f64::consts::FRAC_PI_4;
    let angle = (dy.atan2(dx) / step).round() * step;
    let (ux, uy) = (angle.cos(), angle.sin());
    let along = dx * ux + dy * uy;
    Point::new(a.x + (along * ux).round(), a.y + (along * uy).round())
}
