//! Right arrow: a shaft half the box high and a head over the right 40 %.
//! The other arrows are this one turned.

use super::geometry::place;
use super::Shape;
use crate::pixels::geom::{Point, RectF};

pub struct ArrowRight;

/// The right arrow as fractions of the box, clockwise from the shaft's top
/// left.
pub(super) const ARROW: [(f64, f64); 7] = [
    (0.0, 0.25),
    (0.6, 0.25),
    (0.6, 0.0),
    (1.0, 0.5),
    (0.6, 1.0),
    (0.6, 0.75),
    (0.0, 0.75),
];

impl Shape for ArrowRight {
    fn paths(&self, r: RectF) -> Vec<Vec<Point>> {
        vec![place(r, &ARROW)]
    }
}
