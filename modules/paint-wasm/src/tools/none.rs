//! A tool that does nothing to the pixels: the zoom tool and the text tool
//! live in the web layer.

use super::{Button, Outcome, Tool, ToolContext};
use crate::pixels::geom::Point;

pub struct NoTool;

impl Tool for NoTool {
    fn pointer_down(&mut self, _ctx: &mut ToolContext, _p: Point, _button: Button) {}

    fn pointer_move(&mut self, _ctx: &mut ToolContext, _p: Point) {}

    fn pointer_up(&mut self, _ctx: &mut ToolContext, _p: Point) -> Outcome {
        Outcome::Keep
    }

    fn has_drawing(&self) -> bool {
        false
    }

    fn clean(&mut self) {}
}
