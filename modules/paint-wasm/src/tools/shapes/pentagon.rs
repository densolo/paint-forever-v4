//! Pentagon: a regular pentagon, point up, stretched to the box.

use super::geometry::{fit, star};
use super::Shape;
use crate::pixels::geom::{Point, RectF};

pub struct Pentagon;

impl Shape for Pentagon {
    fn paths(&self, r: RectF) -> Vec<Vec<Point>> {
        vec![fit(r, &star(5, 1.0))]
    }
}
