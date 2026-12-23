//! Shapes: the gallery of the ribbon's Shapes group.
//!
//! Every box shape is a small file with its geometry only: a `Shape` turns a
//! bounding box into closed paths. `ShapeTool` does the rest for all of them,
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
mod hexagon;
mod line;
mod oval;
mod pentagon;
mod rectangle;
mod right_triangle;
mod rounded_rectangle;
mod star4;
mod star5;
mod star6;
mod triangle;

pub use line::LineTool;

use super::frame::{
    constrain_box, match_grip, resize_keeping_ratio, resize_or_move, Grip, Orientation,
};
use super::{paint, Button, Outcome, Overlay, Settings, Tool, ToolContext};
use crate::pixels::geom::{Point, Rect, RectF};
use crate::pixels::ops::Rotation;
use crate::pixels::raster::{fill_polygon, hard_segment};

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

// --- Geometry helpers for the shape files --------------------------------------

/// The point at fractions `(u, v)` of the box.
pub(crate) fn at(r: RectF, u: f64, v: f64) -> Point {
    Point::new(r.x + u * r.w, r.y + v * r.h)
}

/// Points given as fractions of the box, placed in `r`.
pub(crate) fn place(r: RectF, unit: &[(f64, f64)]) -> Vec<Point> {
    unit.iter().map(|&(u, v)| at(r, u, v)).collect()
}

/// Points scaled so that their bounds fill `r` exactly (stars and regular
/// polygons, defined on a circle).
pub(crate) fn fit(r: RectF, points: &[(f64, f64)]) -> Vec<Point> {
    let x0 = points.iter().map(|p| p.0).fold(f64::MAX, f64::min);
    let x1 = points.iter().map(|p| p.0).fold(f64::MIN, f64::max);
    let y0 = points.iter().map(|p| p.1).fold(f64::MAX, f64::min);
    let y1 = points.iter().map(|p| p.1).fold(f64::MIN, f64::max);
    let unit: Vec<(f64, f64)> = points
        .iter()
        .map(|&(x, y)| ((x - x0) / (x1 - x0), (y - y0) / (y1 - y0)))
        .collect();
    place(r, &unit)
}

/// The corners of a star with `n` points (or a regular polygon when
/// `inner` is 1), the first point at the top, on a unit circle.
pub(crate) fn star(n: usize, inner: f64) -> Vec<(f64, f64)> {
    let step = std::f64::consts::PI / n as f64;
    (0..2 * n)
        .filter(|&k| inner < 1.0 || k % 2 == 0)
        .map(|k| {
            let a = -std::f64::consts::FRAC_PI_2 + k as f64 * step;
            let radius = if k % 2 == 0 { 1.0 } else { inner };
            (radius * a.cos(), radius * a.sin())
        })
        .collect()
}

/// Appends an elliptical arc around `(cx, cy)` from angle `from` to `to`
/// (radians, clockwise from the positive x axis since y points down),
/// sampled about every 2 px, both ends included.
pub(crate) fn arc(out: &mut Vec<Point>, cx: f64, cy: f64, rx: f64, ry: f64, from: f64, to: f64) {
    let length = (to - from).abs() * rx.max(ry);
    let n = ((length / 2.0).ceil() as usize).max(4);
    for i in 0..=n {
        let a = from + (to - from) * i as f64 / n as f64;
        out.push(Point::new(cx + rx * a.cos(), cy + ry * a.sin()));
    }
}

/// A closed ellipse filling `r`.
pub(crate) fn ellipse(r: RectF) -> Vec<Point> {
    let mut out = Vec::new();
    let (rx, ry) = (r.w / 2.0, r.h / 2.0);
    arc(
        &mut out,
        r.x + rx,
        r.y + ry,
        rx,
        ry,
        0.0,
        std::f64::consts::TAU,
    );
    out.pop(); // the end repeats the start
    out
}

// --- The tool -------------------------------------------------------------------

struct Drag {
    grip: Grip,
    start: Point,
    end: Point,
}

enum State {
    Idle,
    /// The box being dragged out.
    Drawing {
        start: Point,
        end: Point,
        button: Button,
    },
    /// The shape after release: movable, resizable, rotatable.
    Editing {
        frame: RectF,
        orientation: Orientation,
        button: Button,
        drag: Option<Drag>,
    },
}

pub struct ShapeTool {
    kind: ShapeKind,
    state: State,
    /// Shift as of the last event, so the overlay shows the same box.
    shift: bool,
}

impl Default for ShapeTool {
    fn default() -> Self {
        ShapeTool {
            kind: ShapeKind::Rectangle,
            state: State::Idle,
            shift: false,
        }
    }
}

impl ShapeTool {
    /// Whether a shape is drawn and still editable.
    pub fn is_editing(&self) -> bool {
        matches!(self.state, State::Editing { .. })
    }

    /// Turns or flips the editable shape inside its frame, keeping the
    /// frame's top-left corner (like a selection).
    pub fn rotate(&mut self, ctx: &mut ToolContext, rotation: Rotation) {
        if let State::Editing {
            frame, orientation, ..
        } = &mut self.state
        {
            *orientation = orientation.then(rotation);
            if matches!(rotation, Rotation::Right | Rotation::Left) {
                *frame = RectF::new(frame.x, frame.y, frame.h, frame.w);
            }
            self.redraw(ctx);
        }
    }

    /// The pixel box the shape is drawn in, a drag in progress included.
    fn current(&self, shift: bool) -> Option<(Rect, Orientation, Button)> {
        match &self.state {
            State::Idle => None,
            State::Drawing { start, end, button } => {
                let end = if shift {
                    constrain_box(*start, *end, 1.0)
                } else {
                    *end
                };
                Some((drawn_box(*start, end), Orientation::default(), *button))
            }
            State::Editing {
                frame,
                orientation,
                button,
                drag,
            } => {
                let frame = match drag {
                    Some(d) => dragged(*frame, d, shift),
                    None => *frame,
                };
                Some((frame.round(), *orientation, *button))
            }
        }
    }

    fn redraw(&mut self, ctx: &mut ToolContext) {
        ctx.preview.clear();
        self.shift = ctx.settings.shift;
        let Some((rect, orientation, button)) = self.current(self.shift) else {
            return;
        };
        render(ctx, self.kind.shape(), rect, orientation, button);
    }
}

/// The pixel box from the pixel under `a` to the pixel under `b`, both
/// included.
fn drawn_box(a: Point, b: Point) -> Rect {
    let (a, b) = (a.pixel(), b.pixel());
    Rect::from_corners(
        a.0.min(b.0),
        a.1.min(b.1),
        a.0.max(b.0) + 1,
        a.1.max(b.1) + 1,
    )
    .expect("a box covers at least one pixel")
}

/// The frame after a drag; Shift keeps the frame's ratio on corner grips.
fn dragged(frame: RectF, d: &Drag, shift: bool) -> RectF {
    let (dx, dy) = (d.end.x - d.start.x, d.end.y - d.start.y);
    if shift && frame.h.abs() > 0.0 {
        resize_keeping_ratio(frame, dx, dy, d.grip, (frame.w / frame.h).abs())
    } else {
        resize_or_move(frame, dx, dy, d.grip)
    }
}

/// Draws `shape` into the preview, inside `rect`: the fill first, then the
/// outline along the paths, inset by half the pen so it stays inside.
fn render(
    ctx: &mut ToolContext,
    shape: &dyn Shape,
    rect: Rect,
    orientation: Orientation,
    button: Button,
) {
    let settings: &Settings = ctx.settings;
    let outline = settings.outline == ShapePaint::Solid;
    let fill = settings.fill == ShapePaint::Solid;
    if !outline && !fill {
        return;
    }
    let pen = settings.line_thickness.max(1);
    let (w, h) = (rect.w as f64, rect.h as f64);
    let (lw, lh) = orientation.local_size(w, h);
    let inset = if outline { pen as f64 / 2.0 } else { 0.0 };
    let (ix, iy) = (inset.min(lw / 2.0), inset.min(lh / 2.0));
    let local = RectF::new(ix, iy, lw - 2.0 * ix, lh - 2.0 * iy);
    let paths: Vec<Vec<Point>> = shape
        .paths(local)
        .into_iter()
        .map(|path| {
            path.into_iter()
                .map(|p| {
                    let q = orientation.map(p, lw, lh);
                    Point::new(rect.x as f64 + q.x, rect.y as f64 + q.y)
                })
                .collect()
        })
        .collect();
    let (stroke, other) = match button {
        Button::Primary => (settings.primary, settings.secondary),
        Button::Secondary => (settings.secondary, settings.primary),
    };
    if fill {
        paint(ctx.preview, other, |plot| {
            for path in &paths {
                fill_polygon(path, plot);
            }
        });
    }
    if outline {
        // Thick outlines are mitered rings (square corners, as in MS Paint),
        // clipped to the frame where a sharp tip's miter would leave it.
        let (x0, y0, x1, y1) = (rect.x, rect.y, rect.right(), rect.bottom());
        paint(ctx.preview, stroke, |plot| {
            let mut clipped = |x: i32, y: i32| {
                if x >= x0 && x < x1 && y >= y0 && y < y1 {
                    plot(x, y);
                }
            };
            for path in &paths {
                if pen <= 1 {
                    for (i, &a) in path.iter().enumerate() {
                        hard_segment(a, path[(i + 1) % path.len()], 1, &mut clipped);
                    }
                } else {
                    fill_polygon(&ring(path, pen as f64 / 2.0), &mut clipped);
                }
            }
        });
    }
}

/// The band `half` to each side of the closed path, as one polygon for an
/// even-odd fill: the outer ring, a bridge to the inner ring, the inner ring
/// backwards, and the bridge back (crossed twice, so it cancels out).
fn ring(path: &[Point], half: f64) -> Vec<Point> {
    let outer = offset(path, half);
    let inner = offset(path, -half);
    let mut out = Vec::with_capacity(outer.len() + inner.len() + 2);
    out.extend_from_slice(&outer);
    out.push(outer[0]);
    out.push(inner[0]);
    out.extend(inner[1..].iter().rev());
    out.push(inner[0]);
    out
}

/// The closed path moved `d` along its normals, with mitered corners (a
/// bevel where the miter would be longer than 10 × `d`: only the sharpest
/// tips; outlines are clipped to the frame, so long miters end there).
/// Points closer than a hair are merged first.
fn offset(path: &[Point], d: f64) -> Vec<Point> {
    let mut pts: Vec<Point> = Vec::with_capacity(path.len());
    for &p in path {
        if pts
            .last()
            .is_none_or(|q: &Point| (p.x - q.x).hypot(p.y - q.y) > 1e-6)
        {
            pts.push(p);
        }
    }
    while pts.len() > 1 {
        let (a, b) = (pts[0], pts[pts.len() - 1]);
        if (a.x - b.x).hypot(a.y - b.y) > 1e-6 {
            break;
        }
        pts.pop();
    }
    let n = pts.len();
    if n < 3 {
        return pts;
    }
    // Outward for a clockwise path in y-down coordinates (positive area).
    let area: f64 = (0..n)
        .map(|i| {
            let (p, q) = (pts[i], pts[(i + 1) % n]);
            p.x * q.y - q.x * p.y
        })
        .sum();
    let d = if area >= 0.0 { d } else { -d };
    let normal = |p: Point, q: Point| {
        let (dx, dy) = (q.x - p.x, q.y - p.y);
        let len = dx.hypot(dy);
        (dy / len, -dx / len)
    };
    let mut out = Vec::with_capacity(n + 4);
    for i in 0..n {
        let (prev, p, next) = (pts[(i + n - 1) % n], pts[i], pts[(i + 1) % n]);
        let (n0, n1) = (normal(prev, p), normal(p, next));
        let cos = n0.0 * n1.0 + n0.1 * n1.1;
        let k = 1.0 + cos;
        // The miter is d × sqrt(2 / k) long.
        if k > 2.0 / 100.0 {
            // Miter: the point where both offset edges meet.
            out.push(Point::new(
                p.x + d * (n0.0 + n1.0) / k,
                p.y + d * (n0.1 + n1.1) / k,
            ));
        } else {
            out.push(Point::new(p.x + d * n0.0, p.y + d * n0.1));
            out.push(Point::new(p.x + d * n1.0, p.y + d * n1.1));
        }
    }
    out
}

impl Tool for ShapeTool {
    fn pointer_down(&mut self, ctx: &mut ToolContext, p: Point, button: Button) {
        if let State::Editing { frame, drag, .. } = &mut self.state {
            let grip = match_grip(frame.normalized(), p, ctx.settings.screen_scale);
            if grip != Grip::None {
                *drag = Some(Drag {
                    grip,
                    start: p,
                    end: p,
                });
                return;
            }
        }
        self.kind = ctx.settings.shape;
        self.state = State::Drawing {
            start: p,
            end: p,
            button,
        };
        self.redraw(ctx);
    }

    fn pointer_move(&mut self, ctx: &mut ToolContext, p: Point) {
        match &mut self.state {
            State::Idle => return,
            State::Drawing { end, .. } => *end = p,
            State::Editing { drag, .. } => match drag {
                Some(d) => d.end = p,
                None => return,
            },
        }
        self.redraw(ctx);
    }

    fn pointer_up(&mut self, ctx: &mut ToolContext, p: Point) -> Outcome {
        self.pointer_move(ctx, p);
        let shift = ctx.settings.shift;
        self.state = match std::mem::replace(&mut self.state, State::Idle) {
            State::Idle => State::Idle,
            State::Drawing { start, end, button } => {
                let end = if shift {
                    constrain_box(start, end, 1.0)
                } else {
                    end
                };
                let rect = drawn_box(start, end);
                // A click without a drag draws nothing, as in MS Paint.
                if rect.w < 2 && rect.h < 2 {
                    State::Idle
                } else {
                    State::Editing {
                        frame: RectF::from_rect(rect),
                        orientation: Orientation::default(),
                        button,
                        drag: None,
                    }
                }
            }
            State::Editing {
                frame,
                orientation,
                button,
                drag,
            } => State::Editing {
                frame: match &drag {
                    Some(d) => RectF::from_rect(dragged(frame, d, shift).round()),
                    None => frame,
                },
                orientation,
                button,
                drag: None,
            },
        };
        self.redraw(ctx);
        Outcome::Keep
    }

    fn finish(&mut self, ctx: &mut ToolContext) {
        self.redraw(ctx);
    }

    fn refresh(&mut self, ctx: &mut ToolContext) {
        self.redraw(ctx);
    }

    fn has_drawing(&self) -> bool {
        self.is_editing()
    }

    fn resets_at(&self, p: Point, settings: &Settings) -> bool {
        match &self.state {
            State::Editing { frame, .. } => {
                match_grip(frame.normalized(), p, settings.screen_scale) == Grip::None
            }
            _ => false,
        }
    }

    fn clean(&mut self) {
        self.state = State::Idle;
    }

    fn overlay(&self) -> Overlay {
        // The frame shown is the one being drawn (no grips yet) or the
        // editable shape's (with grips).
        let grips = self.is_editing();
        match self.current(self.shift) {
            Some((rect, _, _)) => {
                let frame = RectF::from_rect(rect);
                Overlay {
                    frame: Some(frame),
                    grips,
                    outline: Vec::new(),
                    size: Some((frame.w, frame.h)),
                    handles: Vec::new(),
                }
            }
            None => Overlay::default(),
        }
    }

    fn as_shape(&mut self) -> Option<&mut ShapeTool> {
        Some(self)
    }
}

#[cfg(test)]
#[path = "mod_tests.rs"]
mod tests;
