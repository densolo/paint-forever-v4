use wasm_bindgen::prelude::*;

use super::tool::Brush;
use crate::pixels::color::Rgba;
use crate::samples;
use crate::tools::brush::BrushStyle;

/// An example stroke of `brush` in the given color, as RGBA pixels of a
/// white `width` × `height` image, for the brush picker.
#[wasm_bindgen]
pub fn brush_sample(brush: Brush, width: u32, height: u32, r: u8, g: u8, b: u8) -> Vec<u8> {
    samples::brush_sample(BrushStyle::from(brush), width, height, Rgba::rgb(r, g, b))
        .data()
        .to_vec()
}
