//! Brushes (Swift's `BrushInstrument` with the drawers in `Brushes/`).
//!
//! A stroke accumulates *coverage* (0 to 255 per pixel) in a buffer the size
//! of the image, keeping the maximum where the stroke overlaps itself, so
//! overlaps inside one stroke never build up to solid color. After every
//! event the touched area of the preview is recomposed from the coverage:
//! the brush color with an alpha that depends on the style. Committing
//! blends that over the image, so separate strokes do build up, as in
//! MS Paint.
//!
//! Every pointer position is kept, including the release point, so strokes
//! end where the pointer was released and keep their corners (the Swift
//! brush dropped points within 8.5 px).

mod rng;
mod stroke;
mod style;
mod texture;

use super::{Button, Outcome, Tool, ToolContext};
use crate::pixels::geom::Point;
use stroke::Stroke;
pub use style::BrushStyle;

#[derive(Default)]
pub struct BrushTool {
    stroke: Option<Stroke>,
}

impl BrushTool {
    fn add(&mut self, ctx: &mut ToolContext, p: Point) {
        if let Some(stroke) = &mut self.stroke {
            if p == stroke.last && stroke.moved {
                return;
            }
            let touched = stroke.segment_to(p);
            if p != stroke.last || touched.is_some() {
                stroke.moved |= stroke.length > 0.0;
            }
            if let Some(area) = touched {
                stroke.compose(ctx, area);
            }
        }
    }
}

impl Tool for BrushTool {
    fn pointer_down(&mut self, ctx: &mut ToolContext, p: Point, button: Button) {
        self.stroke = Some(Stroke::new(ctx, p, button));
        self.add(ctx, p);
    }

    fn pointer_move(&mut self, ctx: &mut ToolContext, p: Point) {
        self.add(ctx, p);
    }

    fn pointer_up(&mut self, ctx: &mut ToolContext, p: Point) -> Outcome {
        self.add(ctx, p);
        Outcome::Commit
    }

    fn tick(&mut self, ctx: &mut ToolContext) {
        if let Some(stroke) = &mut self.stroke {
            if stroke.style == BrushStyle::Airbrush {
                let p = stroke.last;
                if let Some(area) = stroke.spray(p) {
                    stroke.compose(ctx, area);
                }
            }
        }
    }

    fn has_drawing(&self) -> bool {
        self.stroke.is_some()
    }

    fn clean(&mut self) {
        self.stroke = None;
    }
}

#[cfg(test)]
#[path = "mod_tests.rs"]
mod tests;
