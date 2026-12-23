//! Diamond: the box's edge midpoints joined.

use super::geometry::place;
use super::Shape;
use crate::pixels::geom::{Point, RectF};

pub struct Diamond;

impl Shape for Diamond {
    fn paths(&self, r: RectF) -> Vec<Vec<Point>> {
        vec![place(r, &[(0.5, 0.0), (1.0, 0.5), (0.5, 1.0), (0.0, 0.5)])]
    }
}
