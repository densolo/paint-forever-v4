//! Right triangle, the right angle at the bottom left.

use super::geometry::place;
use super::Shape;
use crate::pixels::geom::{Point, RectF};

pub struct RightTriangle;

impl Shape for RightTriangle {
    fn paths(&self, r: RectF) -> Vec<Vec<Point>> {
        vec![place(r, &[(0.0, 0.0), (1.0, 1.0), (0.0, 1.0)])]
    }
}
