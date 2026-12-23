//! Oval callout: an ellipse over the top 75 % of the box, with a tail from
//! its lower left to the bottom left.

use super::geometry::{arc, at};
use super::Shape;
use crate::pixels::geom::{Point, RectF};
use std::f64::consts::{PI, TAU};

pub struct CalloutOval;

const BODY: f64 = 0.75;
/// The tail leaves the ellipse between these angles (clockwise from the
/// right; y points down, so they are on the lower left).
const TAIL_FROM: f64 = 0.60 * PI;
const TAIL_TO: f64 = 0.72 * PI;
const TIP: (f64, f64) = (0.12, 1.0);

impl Shape for CalloutOval {
    fn paths(&self, r: RectF) -> Vec<Vec<Point>> {
        let (rx, ry) = (r.w / 2.0, r.h * BODY / 2.0);
        let mut out = Vec::new();
        // Around the ellipse the long way, from the tail's left side to its
        // right side, then out to the tip.
        arc(
            &mut out,
            r.x + rx,
            r.y + ry,
            rx,
            ry,
            TAIL_TO,
            TAIL_FROM + TAU,
        );
        out.push(at(r, TIP.0, TIP.1));
        vec![out]
    }
}
