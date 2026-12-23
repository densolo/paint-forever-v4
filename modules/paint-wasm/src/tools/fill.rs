//! Flood fill: paints the 4-connected region of the clicked pixel's exact
//! color (Swift's `FillingInstrument` with `ImageFillingUtils`' scanline
//! fill).
//!
//! The region is computed on the committed image and painted into the
//! preview, so the fill is committed (and undone) like any stroke.

use super::{plot_pixel, Button, Outcome, Tool, ToolContext};
use crate::pixels::bitmap::Bitmap;
use crate::pixels::color::Rgba;
use crate::pixels::geom::{Point, Rect};

#[derive(Default)]
pub struct FillTool {
    filled: bool,
}

impl Tool for FillTool {
    fn pointer_down(&mut self, ctx: &mut ToolContext, p: Point, button: Button) {
        let (x, y) = p.pixel();
        let color = ctx.settings.color(button);
        if let Some((spans, bounds)) = flood_region(ctx.image, x, y, color) {
            for (y, x0, x1) in spans {
                for x in x0..x1 {
                    plot_pixel(ctx.preview, x, y, color);
                }
            }
            ctx.preview.mark(Some(bounds));
            self.filled = true;
        }
    }

    fn pointer_move(&mut self, _ctx: &mut ToolContext, _p: Point) {}

    fn pointer_up(&mut self, _ctx: &mut ToolContext, _p: Point) -> Outcome {
        Outcome::Commit
    }

    fn has_drawing(&self) -> bool {
        self.filled
    }

    fn clean(&mut self) {
        self.filled = false;
    }
}

/// A horizontal run of pixels: `(y, x_start, x_end)`, ends inclusive.
type Span = (i32, i32, i32);

/// Whether two pixels are one color to Fill. A fully transparent pixel of an
/// opened file can carry any color underneath; nobody can see it.
fn same(a: Rgba, b: Rgba) -> bool {
    a == b || (a.is_transparent() && b.is_transparent())
}

/// The horizontal spans of the region 4-connected to
/// (x, y) that shares its color, with their bounds. `None` if (x, y) is
/// outside the image or already has `replacement`.
fn flood_region(image: &Bitmap, x: i32, y: i32, replacement: Rgba) -> Option<(Vec<Span>, Rect)> {
    let target = image.get(x, y)?;
    if same(target, replacement) {
        return None;
    }
    let width = image.width() as i32;
    let height = image.height() as i32;
    let mut visited = vec![false; (width * height) as usize];
    let matches = |visited: &[bool], x: i32, y: i32| {
        !visited[(y * width + x) as usize] && image.get(x, y).is_some_and(|c| same(c, target))
    };
    let mut spans = Vec::new();
    let (mut x0b, mut y0b, mut x1b, mut y1b) = (x, y, x, y);
    let mut stack = vec![(x, y)];
    while let Some((sx, sy)) = stack.pop() {
        if !matches(&visited, sx, sy) {
            continue;
        }
        let mut left = sx;
        while left > 0 && matches(&visited, left - 1, sy) {
            left -= 1;
        }
        let mut right = sx + 1;
        while right < width && matches(&visited, right, sy) {
            right += 1;
        }
        for cx in left..right {
            visited[(sy * width + cx) as usize] = true;
        }
        spans.push((sy, left, right));
        x0b = x0b.min(left);
        x1b = x1b.max(right - 1);
        y0b = y0b.min(sy);
        y1b = y1b.max(sy);
        for ny in [sy - 1, sy + 1] {
            if ny < 0 || ny >= height {
                continue;
            }
            let mut in_run = false;
            for cx in left..right {
                let m = matches(&visited, cx, ny);
                if m && !in_run {
                    stack.push((cx, ny));
                }
                in_run = m;
            }
        }
    }
    Some((spans, Rect::from_corners(x0b, y0b, x1b + 1, y1b + 1)?))
}

#[cfg(test)]
#[path = "fill_tests.rs"]
mod tests;
