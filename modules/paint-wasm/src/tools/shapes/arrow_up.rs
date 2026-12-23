//! Up arrow: the right arrow turned a quarter counterclockwise.

use super::arrow_right::ARROW;
use super::geometry::place;
use super::Shape;
use crate::pixels::geom::{Point, RectF};

pub struct ArrowUp;

impl Shape for ArrowUp {
    fn paths(&self, r: RectF) -> Vec<Vec<Point>> {
        let unit: Vec<(f64, f64)> = ARROW.iter().map(|&(u, v)| (v, 1.0 - u)).collect();
        vec![place(r, &unit)]
    }
}
