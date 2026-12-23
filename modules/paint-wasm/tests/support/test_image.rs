//! Fixture images with exactly known pixels (Swift's `TestImage`).

use paint_wasm::pixels::bitmap::Bitmap;
use paint_wasm::pixels::color::Rgba;
use paint_wasm::pixels::geom::Rect;

/// `(x, y, w, h)` and the color to paint there.
pub type ColoredRect = ((i32, i32, i32, i32), Rgba);

/// A `width` × `height` image filled with `background`, with each rect
/// `(x, y, w, h)` painted in its color.
pub fn make_image(width: u32, height: u32, background: Rgba, rects: &[ColoredRect]) -> Bitmap {
    let mut b = Bitmap::new(width, height, background);
    for &((x, y, w, h), color) in rects {
        if let Some(r) = Rect::new(x, y, w, h) {
            b.fill_rect(r, color);
        }
    }
    b
}
