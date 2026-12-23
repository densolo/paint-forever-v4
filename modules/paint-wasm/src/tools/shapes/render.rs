//! Drawing a shape's paths: the fill, then the outline as mitered rings.

use super::{Shape, ShapePaint};
use crate::pixels::geom::{Point, Rect, RectF};
use crate::pixels::raster::{fill_polygon, hard_segment};
use crate::tools::frame::Orientation;
use crate::tools::{paint, Button, Settings, ToolContext};

/// Draws `shape` into the preview, inside `rect`: the fill first, then the
/// outline along the paths, inset by half the pen so it stays inside.
pub(super) fn render(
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
