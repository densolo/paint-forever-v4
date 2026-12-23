//! Rounded rectangular callout: a rounded rectangle over the top 75 % of the
//! box, with a tail from its bottom edge to the bottom left.

use super::geometry::{arc, at};
use super::Shape;
use crate::pixels::geom::{Point, RectF};
use std::f64::consts::{FRAC_PI_2, PI};

pub struct CalloutRounded;

/// Where the body ends and where the tail starts on its bottom edge.
const BODY: f64 = 0.75;
const TAIL_FROM: f64 = 0.2;
const TAIL_TO: f64 = 0.35;
const TIP: (f64, f64) = (0.12, 1.0);

impl Shape for CalloutRounded {
    fn paths(&self, r: RectF) -> Vec<Vec<Point>> {
        let bottom = r.y + r.h * BODY;
        // The corners stay clear of the tail.
        let k = (r.w.min(r.h * BODY) / 5.0).min(r.w * TAIL_FROM);
        let mut out = Vec::new();
        arc(&mut out, r.x + k, r.y + k, k, k, PI, PI + FRAC_PI_2);
        arc(&mut out, r.right() - k, r.y + k, k, k, -FRAC_PI_2, 0.0);
        arc(&mut out, r.right() - k, bottom - k, k, k, 0.0, FRAC_PI_2);
        // The bottom edge runs right to left, through the tail.
        out.push(Point::new(r.x + r.w * TAIL_TO, bottom));
        out.push(at(r, TIP.0, TIP.1));
        out.push(Point::new(r.x + r.w * TAIL_FROM, bottom));
        arc(&mut out, r.x + k, bottom - k, k, k, FRAC_PI_2, PI);
        vec![out]
    }
}
