//! Geometry helpers for the shape files: points in a box, stars, arcs.

use crate::pixels::geom::{Point, RectF};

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
