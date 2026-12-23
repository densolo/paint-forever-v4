use wasm_bindgen::prelude::*;

use super::tool::Shape;
use crate::pixels::geom::RectF;
use crate::tools::ShapeKind;

/// A shape's paths in a `width` × `height` box, for the gallery icons:
/// `x, y` pairs, each path ended by `NaN, NaN`.
#[wasm_bindgen]
pub fn shape_outline(shape: Shape, width: f64, height: f64) -> Vec<f64> {
    let mut out = Vec::new();
    for path in ShapeKind::from(shape)
        .shape()
        .paths(RectF::new(0.0, 0.0, width, height))
    {
        for p in path {
            out.push(p.x);
            out.push(p.y);
        }
        out.push(f64::NAN);
        out.push(f64::NAN);
    }
    out
}
