//! Five-point star, stretched to the box. The inner radius makes the
//! classic star whose edges line up (1 / φ²).

use super::geometry::{fit, star};
use super::Shape;
use crate::pixels::geom::{Point, RectF};

pub struct Star5;

impl Shape for Star5 {
    fn paths(&self, r: RectF) -> Vec<Vec<Point>> {
        vec![fit(r, &star(5, 0.381_966))]
    }
}
