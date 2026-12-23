//! Rounded rectangle: quarter-circle corners with a radius of a fifth of the
//! shorter side.

use super::geometry::arc;
use super::Shape;
use crate::pixels::geom::{Point, RectF};
use std::f64::consts::{FRAC_PI_2, PI};

pub struct RoundedRectangle;

impl Shape for RoundedRectangle {
    fn paths(&self, r: RectF) -> Vec<Vec<Point>> {
        vec![rounded(r, r.w.min(r.h) / 5.0)]
    }
}

/// A rectangle with round corners of `radius`, clockwise from the top left.
pub(super) fn rounded(r: RectF, radius: f64) -> Vec<Point> {
    let k = radius.min(r.w / 2.0).min(r.h / 2.0);
    let mut out = Vec::new();
    arc(&mut out, r.x + k, r.y + k, k, k, PI, PI + FRAC_PI_2);
    arc(&mut out, r.right() - k, r.y + k, k, k, -FRAC_PI_2, 0.0);
    arc(
        &mut out,
        r.right() - k,
        r.bottom() - k,
        k,
        k,
        0.0,
        FRAC_PI_2,
    );
    arc(&mut out, r.x + k, r.bottom() - k, k, k, FRAC_PI_2, PI);
    out
}
