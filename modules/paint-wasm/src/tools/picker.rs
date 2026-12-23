//! Color picker: reports the color of the pixel under the press
//! (Swift's `ColorPickerInstrument`). It never changes the image; the web
//! layer puts the color into the primary or secondary slot.

use super::{Button, Event, Outcome, Tool, ToolContext};
use crate::pixels::color::Rgba;
use crate::pixels::geom::Point;

pub struct PickerTool;

impl Tool for PickerTool {
    fn pointer_down(&mut self, ctx: &mut ToolContext, p: Point, button: Button) {
        let (x, y) = p.pixel();
        if let Some(color) = ctx.image.get(x, y) {
            // The drawing colors are opaque or transparent, nothing between.
            let color = if color.is_transparent() {
                Rgba::TRANSPARENT
            } else {
                Rgba::rgb(color.0[0], color.0[1], color.0[2])
            };
            ctx.events.push(Event::ColorPicked { color, button });
        }
    }

    fn pointer_move(&mut self, _ctx: &mut ToolContext, _p: Point) {}

    fn pointer_up(&mut self, _ctx: &mut ToolContext, _p: Point) -> Outcome {
        Outcome::Keep
    }

    fn has_drawing(&self) -> bool {
        false
    }

    fn clean(&mut self) {}
}
