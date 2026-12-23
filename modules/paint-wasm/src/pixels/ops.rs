//! Whole-image operations: rotate, flip, resize, skew and canvas size
//! (Swift's `RotateOperation`, `ImageResizeUtils`, `ImageSkewUtils` and the
//! canvas grips). Each returns a new bitmap; the document records the old
//! one as a whole-image patch.

use crate::pixels::bitmap::Bitmap;
use crate::pixels::color::Rgba;

/// The items of the Rotate menu.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Rotation {
    Right,
    Left,
    Half,
    FlipVertical,
    FlipHorizontal,
}

pub fn rotate(src: &Bitmap, kind: Rotation) -> Bitmap {
    let (w, h) = (src.width() as i32, src.height() as i32);
    let (nw, nh) = match kind {
        Rotation::Right | Rotation::Left => (h, w),
        _ => (w, h),
    };
    let mut out = Bitmap::new(nw as u32, nh as u32, Rgba::WHITE);
    for y in 0..h {
        for x in 0..w {
            let c = src.get(x, y).unwrap();
            let (nx, ny) = match kind {
                Rotation::Right => (h - 1 - y, x),
                Rotation::Left => (y, w - 1 - x),
                Rotation::Half => (w - 1 - x, h - 1 - y),
                Rotation::FlipHorizontal => (w - 1 - x, y),
                Rotation::FlipVertical => (x, h - 1 - y),
            };
            out.set(nx, ny, c);
        }
    }
    out
}

/// Scales the image to `w` × `h`: area averaging when shrinking, nearest
/// neighbor when enlarging (crisp pixels, as MS Paint does).
pub fn scale(src: &Bitmap, w: u32, h: u32) -> Bitmap {
    let (w, h) = (w.max(1), h.max(1));
    let (sw, sh) = (src.width() as f64, src.height() as f64);
    let fx = sw / w as f64;
    let fy = sh / h as f64;
    let mut out = Bitmap::new(w, h, Rgba::WHITE);
    for y in 0..h as i32 {
        let y0 = y as f64 * fy;
        let y1 = y0 + fy;
        for x in 0..w as i32 {
            let x0 = x as f64 * fx;
            let x1 = x0 + fx;
            let color = if fx <= 1.0 && fy <= 1.0 {
                src.get(x0.floor() as i32, y0.floor() as i32).unwrap()
            } else {
                average(src, x0, y0, x1.max(x0 + 1.0), y1.max(y0 + 1.0))
            };
            out.set(x, y, color);
        }
    }
    out
}

/// The average color of the source area `[x0, x1) × [y0, y1)`, weighted by
/// how much of each pixel the area covers.
fn average(src: &Bitmap, x0: f64, y0: f64, x1: f64, y1: f64) -> Rgba {
    let mut sum = [0.0f64; 4];
    let mut total = 0.0;
    let max_x = src.width() as i32 - 1;
    let max_y = src.height() as i32 - 1;
    for sy in y0.floor() as i32..(y1.ceil() as i32).min(max_y + 1) {
        let wy = (y1.min(sy as f64 + 1.0) - y0.max(sy as f64)).max(0.0);
        for sx in x0.floor() as i32..(x1.ceil() as i32).min(max_x + 1) {
            let wx = (x1.min(sx as f64 + 1.0) - x0.max(sx as f64)).max(0.0);
            let weight = wx * wy;
            if weight <= 0.0 {
                continue;
            }
            let c = src.get(sx, sy).unwrap().0;
            let a = c[3] as f64 * weight;
            for i in 0..3 {
                sum[i] += c[i] as f64 * a;
            }
            sum[3] += a;
            total += weight;
        }
    }
    if sum[3] <= 0.0 || total <= 0.0 {
        return Rgba::TRANSPARENT;
    }
    Rgba([
        (sum[0] / sum[3]).round() as u8,
        (sum[1] / sum[3]).round() as u8,
        (sum[2] / sum[3]).round() as u8,
        (sum[3] / total).round() as u8,
    ])
}

/// Skews the image by angles in degrees; the canvas grows to fit and the
/// exposed corners are `background`, white in Swift (Swift's `ImageSkewUtils.skewImage`). A
/// positive horizontal angle moves the top to the right, a positive
/// vertical angle moves the right side up, as in MS Paint.
pub fn skew(src: &Bitmap, horizontal: f64, vertical: f64, background: Rgba) -> Bitmap {
    let kx = horizontal.to_radians().tan();
    let ky = vertical.to_radians().tan();
    let (w, h) = (src.width() as f64, src.height() as f64);
    let nw = (w + (h * kx).abs()).floor().max(1.0);
    let nh = (h + (w * ky).abs()).floor().max(1.0);
    // Work in bottom-left coordinates, like Core Graphics: x' = x + kx·y,
    // y' = y + ky·x, shifted so the result starts at 0.
    let off_x = if kx < 0.0 { (h * kx).abs() } else { 0.0 };
    let off_y = if ky < 0.0 { (w * ky).abs() } else { 0.0 };
    let det = 1.0 - kx * ky;
    let mut out = Bitmap::new(nw as u32, nh as u32, background);
    for ty in 0..nh as i32 {
        // Center of the destination pixel, bottom-left origin.
        let by = nh - ty as f64 - 0.5 - off_y;
        for tx in 0..nw as i32 {
            let bx = tx as f64 + 0.5 - off_x;
            let sx = (bx - kx * by) / det;
            let sy = (by - ky * bx) / det;
            if sx < 0.0 || sy < 0.0 || sx >= w || sy >= h {
                continue;
            }
            let px = sx.floor() as i32;
            let py = (h - sy).floor() as i32; // back to top-left rows
            if let Some(c) = src.get(px, py.min(h as i32 - 1)) {
                out.set(tx, ty, c);
            }
        }
    }
    out
}

/// Changes the canvas size, keeping the picture at the top-left corner:
/// new areas are `background`, areas past the new edges are cut off.
pub fn canvas_size(src: &Bitmap, w: u32, h: u32, background: Rgba) -> Bitmap {
    let mut out = Bitmap::new(w.max(1), h.max(1), background);
    if let Some(keep) = out.clip(src.bounds()) {
        out.write_rect(keep, &src.copy_rect(keep));
    }
    out
}

#[cfg(test)]
#[path = "ops_tests.rs"]
mod tests;
