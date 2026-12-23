//! Oval: the ellipse filling the box.

use super::geometry::ellipse;
use super::Shape;
use crate::pixels::geom::{Point, RectF};

pub struct Oval;

impl Shape for Oval {
    fn paths(&self, r: RectF) -> Vec<Vec<Point>> {
        vec![ellipse(r)]
    }
}
