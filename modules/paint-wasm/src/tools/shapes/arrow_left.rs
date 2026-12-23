//! Left arrow: the right arrow mirrored.

use super::arrow_right::ARROW;
use super::geometry::place;
use super::Shape;
use crate::pixels::geom::{Point, RectF};

pub struct ArrowLeft;

impl Shape for ArrowLeft {
    fn paths(&self, r: RectF) -> Vec<Vec<Point>> {
        let unit: Vec<(f64, f64)> = ARROW.iter().map(|&(u, v)| (1.0 - u, v)).collect();
        vec![place(r, &unit)]
    }
}
