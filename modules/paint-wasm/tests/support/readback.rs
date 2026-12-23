//! Reading pixels back (Swift's `Support/Bitmap.swift` and `RGBA.swift`).

use paint_wasm::pixels::bitmap::Bitmap;
use paint_wasm::pixels::color::Rgba;
use paint_wasm::pixels::geom::Rect;

pub const WHITE: Rgba = Rgba([255, 255, 255, 255]);
pub const BLACK: Rgba = Rgba([0, 0, 0, 255]);
pub const RED: Rgba = Rgba([255, 0, 0, 255]);
pub const GREEN: Rgba = Rgba([0, 255, 0, 255]);
pub const BLUE: Rgba = Rgba([0, 0, 255, 255]);
pub const CLEAR: Rgba = Rgba([0, 0, 0, 0]);

/// Compares per channel. The tolerance absorbs antialiasing at edges.
pub fn is_close(a: Rgba, b: Rgba, tolerance: i32) -> bool {
    a.0.iter()
        .zip(b.0.iter())
        .all(|(x, y)| (*x as i32 - *y as i32).abs() <= tolerance)
}

pub trait BitmapExt {
    fn pixel(&self, x: i32, y: i32) -> Rgba;
    fn size(&self) -> (u32, u32);
    /// Number of pixels in `rect` (or everywhere) that satisfy `pred`.
    fn count_where(&self, rect: Option<Rect>, pred: impl Fn(Rgba) -> bool) -> usize;
    fn count_of(&self, color: Rgba) -> usize {
        self.count_where(None, |c| is_close(c, color, 12))
    }
    fn count_of_tol(&self, color: Rgba, tolerance: i32) -> usize {
        self.count_where(None, |c| is_close(c, color, tolerance))
    }
    /// The smallest rect containing every pixel that satisfies `pred`.
    fn bounds_where(&self, pred: impl Fn(Rgba) -> bool) -> Option<Rect>;
    fn bounds_of(&self, color: Rgba) -> Option<Rect> {
        self.bounds_where(|c| is_close(c, color, 12))
    }
    /// Bounds of everything that differs from white.
    fn painted_bounds(&self) -> Option<Rect> {
        self.bounds_where(|c| !is_close(c, WHITE, 12))
    }
    /// A coarse text picture for failure messages (one character per
    /// `step` × `step` block): `.` white, `r` `g` `b`, `#` black, space
    /// transparent, `?` other.
    fn ascii(&self, step: i32) -> String;
}

impl BitmapExt for Bitmap {
    fn pixel(&self, x: i32, y: i32) -> Rgba {
        self.get(x, y).unwrap_or_else(|| {
            panic!(
                "pixel ({x}, {y}) is outside {}x{}",
                self.width(),
                self.height()
            )
        })
    }

    fn size(&self) -> (u32, u32) {
        (self.width(), self.height())
    }

    fn count_where(&self, rect: Option<Rect>, pred: impl Fn(Rgba) -> bool) -> usize {
        let Some(area) = self.clip(rect.unwrap_or(self.bounds())) else {
            return 0;
        };
        let mut total = 0;
        for y in area.y..area.bottom() {
            for x in area.x..area.right() {
                if pred(self.pixel(x, y)) {
                    total += 1;
                }
            }
        }
        total
    }

    fn bounds_where(&self, pred: impl Fn(Rgba) -> bool) -> Option<Rect> {
        let (mut x0, mut y0, mut x1, mut y1) = (i32::MAX, i32::MAX, i32::MIN, i32::MIN);
        for y in 0..self.height() as i32 {
            for x in 0..self.width() as i32 {
                if pred(self.pixel(x, y)) {
                    x0 = x0.min(x);
                    y0 = y0.min(y);
                    x1 = x1.max(x);
                    y1 = y1.max(y);
                }
            }
        }
        if x0 > x1 {
            return None;
        }
        Rect::from_corners(x0, y0, x1 + 1, y1 + 1)
    }

    fn ascii(&self, step: i32) -> String {
        let mut rows = Vec::new();
        let mut y = step / 2;
        while y < self.height() as i32 {
            let mut row = String::new();
            let mut x = step / 2;
            while x < self.width() as i32 {
                let c = self.pixel(x, y);
                row.push(if c.alpha() < 128 {
                    ' '
                } else if is_close(c, WHITE, 12) {
                    '.'
                } else if is_close(c, RED, 60) {
                    'r'
                } else if is_close(c, GREEN, 60) {
                    'g'
                } else if is_close(c, BLUE, 60) {
                    'b'
                } else if is_close(c, BLACK, 60) {
                    '#'
                } else {
                    '?'
                });
                x += step;
            }
            rows.push(row);
            y += step;
        }
        rows.join("\n")
    }
}
