//! Six-point star (two crossed triangles), stretched to the box.

use super::geometry::{fit, star};
use super::Shape;
use crate::pixels::geom::{Point, RectF};

pub struct Star6;

impl Shape for Star6 {
    fn paths(&self, r: RectF) -> Vec<Vec<Point>> {
        vec![fit(r, &star(6, 1.0 / 3f64.sqrt()))]
    }
}
