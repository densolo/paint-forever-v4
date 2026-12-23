//! Four-point star, stretched to the box.

use super::{fit, star, Shape};
use crate::pixels::geom::{Point, RectF};

pub struct Star4;

impl Shape for Star4 {
    fn paths(&self, r: RectF) -> Vec<Vec<Point>> {
        vec![fit(r, &star(4, 0.35))]
    }
}
