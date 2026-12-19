//! Flood fill: paints the 4-connected region of the clicked pixel's color.
//!
//! The region is computed on the committed image and painted into the
//! preview, so the fill is committed (and undone) like any stroke.

use super::{Button, Outcome, Tool, ToolContext};
use crate::bitmap::Bitmap;
use crate::color::Rgba;
use crate::geom::{union_into, Point, Rect};

#[derive(Default)]
pub struct FillTool {
    filled: bool,
}

impl Tool for FillTool {
    fn pointer_down(&mut self, ctx: &mut ToolContext, p: Point, button: Button) {
        let x = p.x.floor() as i32;
        let y = p.y.floor() as i32;
        let color = ctx.settings.color(button);
        let region = flood_region(ctx.image, x, y, color);
        if let Some((pixels, bounds)) = region {
            for (px, py) in pixels {
                ctx.preview.bitmap_mut().set(px, py, color);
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

/// The pixels 4-connected to (x, y) that share its color, with their bounds.
/// `None` if (x, y) is outside the image or already has `replacement`.
fn flood_region(
    image: &Bitmap,
    x: i32,
    y: i32,
    replacement: Rgba,
) -> Option<(Vec<(i32, i32)>, Rect)> {
    let target = image.get(x, y)?;
    if target == replacement {
        return None;
    }
    let width = image.width() as usize;
    let mut visited = vec![false; width * image.height() as usize];
    let mut pixels = Vec::new();
    let mut bounds = None;
    let mut stack = vec![(x, y)];
    while let Some((cx, cy)) = stack.pop() {
        if image.get(cx, cy) != Some(target) {
            continue;
        }
        let i = cy as usize * width + cx as usize;
        if visited[i] {
            continue;
        }
        visited[i] = true;
        pixels.push((cx, cy));
        union_into(&mut bounds, Rect::new(cx, cy, 1, 1));
        stack.extend([(cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)]);
    }
    Some((pixels, bounds?))
}

#[cfg(test)]
#[path = "fill_tests.rs"]
mod tests;
