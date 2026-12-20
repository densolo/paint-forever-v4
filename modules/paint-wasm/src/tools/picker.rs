//! Color picker: reports the color of the pixel under the press
//! (Swift's `ColorPickerInstrument`). It never changes the image; the web
//! layer puts the color into the primary or secondary slot.

use super::{Button, Event, Outcome, Tool, ToolContext};
use crate::geom::Point;

pub struct PickerTool;

impl Tool for PickerTool {
    fn pointer_down(&mut self, ctx: &mut ToolContext, p: Point, button: Button) {
        let (x, y) = p.pixel();
        if let Some(color) = ctx.image.get(x, y) {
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
