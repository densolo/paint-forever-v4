//! Hexagon with flat top and bottom, as in MS Paint.

use super::geometry::place;
use super::Shape;
use crate::pixels::geom::{Point, RectF};

pub struct Hexagon;

impl Shape for Hexagon {
    fn paths(&self, r: RectF) -> Vec<Vec<Point>> {
        vec![place(
            r,
            &[
                (0.25, 0.0),
                (0.75, 0.0),
                (1.0, 0.5),
                (0.75, 1.0),
                (0.25, 1.0),
                (0.0, 0.5),
            ],
        )]
    }
}
