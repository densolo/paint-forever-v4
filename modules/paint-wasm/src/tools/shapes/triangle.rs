//! Isosceles triangle, apex at the top center.

use super::geometry::place;
use super::Shape;
use crate::pixels::geom::{Point, RectF};

pub struct Triangle;

impl Shape for Triangle {
    fn paths(&self, r: RectF) -> Vec<Vec<Point>> {
        vec![place(r, &[(0.5, 0.0), (1.0, 1.0), (0.0, 1.0)])]
    }
}
