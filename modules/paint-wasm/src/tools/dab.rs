//! A placeholder stroke tool: one round dab per pointer position.
//!
//! It keeps the scaffold's behavior (fast strokes break into dots) so the
//! core design can be exercised. The real pencil, with consecutive points
//! joined by lines, comes in phase 4.

use super::{Button, Outcome, Tool, ToolContext};
use crate::bitmap::Layer;
use crate::color::Rgba;
use crate::geom::{Point, Rect};

#[derive(Default)]
pub struct DabTool {
    /// The color of the gesture in progress; `None` between gestures.
    color: Option<Rgba>,
}

impl DabTool {
    fn dab(&self, ctx: &mut ToolContext, p: Point) {
        if let Some(color) = self.color {
            draw_disc(ctx.preview, p, ctx.settings.thickness, color);
        }
    }
}

impl Tool for DabTool {
    fn pointer_down(&mut self, ctx: &mut ToolContext, p: Point, button: Button) {
        self.color = Some(ctx.settings.color(button));
        self.dab(ctx, p);
    }

    fn pointer_move(&mut self, ctx: &mut ToolContext, p: Point) {
        self.dab(ctx, p);
    }

    fn pointer_up(&mut self, ctx: &mut ToolContext, p: Point) -> Outcome {
        self.dab(ctx, p);
        Outcome::Commit
    }

    fn has_drawing(&self) -> bool {
        self.color.is_some()
    }

    fn clean(&mut self) {
        self.color = None;
    }
}

/// Fills the pixels whose centers lie within a disc of the given diameter
/// around `p`. A diameter of 1 paints the single pixel under `p`.
pub fn draw_disc(layer: &mut Layer, p: Point, diameter: u32, color: Rgba) {
    let radius = diameter.max(1) as f64 / 2.0;
    let x0 = (p.x - radius).floor() as i32;
    let y0 = (p.y - radius).floor() as i32;
    let x1 = (p.x + radius).ceil() as i32;
    let y1 = (p.y + radius).ceil() as i32;
    let r2 = radius * radius;
    let mut painted = None;
    for y in y0..y1 {
        for x in x0..x1 {
            let dx = x as f64 + 0.5 - p.x;
            let dy = y as f64 + 0.5 - p.y;
            if dx * dx + dy * dy <= r2 && layer.bitmap_mut().set(x, y, color) {
                crate::geom::union_into(&mut painted, Rect::new(x, y, 1, 1));
            }
        }
    }
    layer.mark(painted);
}

#[cfg(test)]
#[path = "dab_tests.rs"]
mod tests;
