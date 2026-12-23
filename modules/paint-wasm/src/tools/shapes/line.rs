//! Line: one straight segment from the press to the release, in the
//! button's color and the line thickness (Swift's `LineInstrument`). It
//! stays in the preview after release and is committed by the next press
//! elsewhere or a tool switch, so each line is one undo step. Shift snaps it
//! to the nearest multiple of 45°, as in MS Paint.
//!
//! While it is editable, as in MS Paint (beyond the Swift app): a grip at
//! each end moves that end, and dragging the line itself moves the whole
//! line. Plan: `_docs/plans/2026-12-21-line-grips.md`.

use crate::pixels::color::Rgba;
use crate::pixels::geom::Point;
use crate::pixels::raster::hard_segment;
use crate::tools::frame::grip_hit;
use crate::tools::{paint, Button, Outcome, Overlay, Settings, Tool, ToolContext};

/// How far from the line, in screen pixels beyond half its width, a press
/// still grabs it.
const LINE_SLACK: f64 = 3.0;

#[derive(Default)]
pub struct LineTool {
    start: Option<(Point, Rgba)>,
    end: Option<Point>,
    /// True from the press that starts a line to its release.
    drawing: bool,
    /// An editable line's grip or body being dragged.
    drag: Option<Drag>,
}

/// What a press on an editable line grabs.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Handle {
    Start,
    End,
    Body,
}

#[derive(Clone, Copy)]
struct Drag {
    handle: Handle,
    from: Point,
    /// The ends when the drag began.
    a: Point,
    b: Point,
}

impl LineTool {
    fn redraw(&mut self, ctx: &mut ToolContext) {
        ctx.preview.clear();
        if let (Some((a, color)), Some(b)) = (self.start, self.end) {
            let width = ctx.settings.line_thickness;
            paint(ctx.preview, color, |plot| hard_segment(a, b, width, plot));
        }
    }

    /// The ends of an editable line (drawn and released). A click draws a
    /// line of no length, which has nothing to adjust.
    fn ends(&self) -> Option<(Point, Point)> {
        match (self.start, self.end) {
            (Some((a, _)), Some(b)) if !self.drawing && a != b => Some((a, b)),
            _ => None,
        }
    }

    /// What a press at `p` grabs on the editable line, if anything. The end
    /// grips win over the line itself.
    fn handle_at(&self, p: Point, settings: &Settings) -> Option<Handle> {
        let (a, b) = self.ends()?;
        let scale = settings.screen_scale;
        if grip_hit(b, p, scale) {
            return Some(Handle::End);
        }
        if grip_hit(a, p, scale) {
            return Some(Handle::Start);
        }
        let reach = settings.line_thickness as f64 / 2.0 + LINE_SLACK * scale;
        (distance_to_segment(p, a, b) <= reach).then_some(Handle::Body)
    }
}

impl Tool for LineTool {
    fn pointer_down(&mut self, ctx: &mut ToolContext, p: Point, button: Button) {
        if let (Some(handle), Some((a, b))) = (self.handle_at(p, ctx.settings), self.ends()) {
            self.drag = Some(Drag {
                handle,
                from: p,
                a,
                b,
            });
            return;
        }
        self.start = Some((p, ctx.settings.color(button)));
        self.end = None;
        self.drawing = true;
        self.redraw(ctx);
    }

    fn pointer_move(&mut self, ctx: &mut ToolContext, p: Point) {
        let shift = ctx.settings.shift;
        if let Some(d) = self.drag {
            let (Some((a, color)), Some(b)) = (self.start, self.end) else {
                return;
            };
            let (a, b) = match d.handle {
                Handle::Start => (if shift { snap_45(b, p) } else { p }, b),
                Handle::End => (a, if shift { snap_45(a, p) } else { p }),
                Handle::Body => {
                    // Whole pixels, so the line keeps its exact shape.
                    let (dx, dy) = ((p.x - d.from.x).round(), (p.y - d.from.y).round());
                    (
                        Point::new(d.a.x + dx, d.a.y + dy),
                        Point::new(d.b.x + dx, d.b.y + dy),
                    )
                }
            };
            self.start = Some((a, color));
            self.end = Some(b);
            self.redraw(ctx);
            return;
        }
        if !self.drawing {
            return;
        }
        if let Some((a, _)) = self.start {
            self.end = Some(if shift { snap_45(a, p) } else { p });
            self.redraw(ctx);
        }
    }

    fn pointer_up(&mut self, ctx: &mut ToolContext, p: Point) -> Outcome {
        self.pointer_move(ctx, p);
        self.drag = None;
        self.drawing = false;
        Outcome::Keep
    }

    fn refresh(&mut self, ctx: &mut ToolContext) {
        self.redraw(ctx);
    }

    fn has_drawing(&self) -> bool {
        self.start.is_some() && self.end.is_some()
    }

    fn resets_at(&self, p: Point, settings: &Settings) -> bool {
        self.has_drawing() && self.handle_at(p, settings).is_none()
    }

    fn clean(&mut self) {
        self.start = None;
        self.end = None;
        self.drawing = false;
        self.drag = None;
    }

    fn overlay(&self) -> Overlay {
        let size = match (self.start, self.end) {
            (Some((a, _)), Some(b)) => Some(((b.x - a.x).abs(), (b.y - a.y).abs())),
            _ => None,
        };
        Overlay {
            size,
            handles: self.ends().map(|(a, b)| vec![a, b]).unwrap_or_default(),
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

/// The distance from `p` to the segment from `a` to `b`.
fn distance_to_segment(p: Point, a: Point, b: Point) -> f64 {
    let (dx, dy) = (b.x - a.x, b.y - a.y);
    let len2 = dx * dx + dy * dy;
    if len2 == 0.0 {
        return p.distance(a);
    }
    let t = (((p.x - a.x) * dx + (p.y - a.y) * dy) / len2).clamp(0.0, 1.0);
    p.distance(Point::new(a.x + t * dx, a.y + t * dy))
}

#[cfg(test)]
#[path = "line_tests.rs"]
mod tests;
