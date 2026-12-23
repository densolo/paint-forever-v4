//! `ShapeTool`: drawing a box shape and editing it in its frame. The
//! behavior is described in the module above.

use super::render::render;
use super::ShapeKind;
use crate::pixels::geom::{Point, Rect, RectF};
use crate::pixels::ops::Rotation;
use crate::tools::frame::{
    constrain_box, match_grip, resize_keeping_ratio, resize_or_move, Grip, Orientation,
};
use crate::tools::{Button, Outcome, Overlay, Settings, Tool, ToolContext};

struct Drag {
    grip: Grip,
    start: Point,
    end: Point,
}

enum State {
    Idle,
    /// The box being dragged out.
    Drawing {
        start: Point,
        end: Point,
        button: Button,
    },
    /// The shape after release: movable, resizable, rotatable.
    Editing {
        frame: RectF,
        orientation: Orientation,
        button: Button,
        drag: Option<Drag>,
    },
}

pub struct ShapeTool {
    kind: ShapeKind,
    state: State,
    /// Shift as of the last event, so the overlay shows the same box.
    shift: bool,
}

impl Default for ShapeTool {
    fn default() -> Self {
        ShapeTool {
            kind: ShapeKind::Rectangle,
            state: State::Idle,
            shift: false,
        }
    }
}

impl ShapeTool {
    /// Whether a shape is drawn and still editable.
    pub fn is_editing(&self) -> bool {
        matches!(self.state, State::Editing { .. })
    }

    /// Turns or flips the editable shape inside its frame, keeping the
    /// frame's top-left corner (like a selection).
    pub fn rotate(&mut self, ctx: &mut ToolContext, rotation: Rotation) {
        if let State::Editing {
            frame, orientation, ..
        } = &mut self.state
        {
            *orientation = orientation.then(rotation);
            if matches!(rotation, Rotation::Right | Rotation::Left) {
                *frame = RectF::new(frame.x, frame.y, frame.h, frame.w);
            }
            self.redraw(ctx);
        }
    }

    /// The pixel box the shape is drawn in, a drag in progress included.
    fn current(&self, shift: bool) -> Option<(Rect, Orientation, Button)> {
        match &self.state {
            State::Idle => None,
            State::Drawing { start, end, button } => {
                let end = if shift {
                    constrain_box(*start, *end, 1.0)
                } else {
                    *end
                };
                Some((drawn_box(*start, end), Orientation::default(), *button))
            }
            State::Editing {
                frame,
                orientation,
                button,
                drag,
            } => {
                let frame = match drag {
                    Some(d) => dragged(*frame, d, shift),
                    None => *frame,
                };
                Some((frame.round(), *orientation, *button))
            }
        }
    }

    fn redraw(&mut self, ctx: &mut ToolContext) {
        ctx.preview.clear();
        self.shift = ctx.settings.shift;
        let Some((rect, orientation, button)) = self.current(self.shift) else {
            return;
        };
        render(ctx, self.kind.shape(), rect, orientation, button);
    }
}

/// The pixel box from the pixel under `a` to the pixel under `b`, both
/// included.
fn drawn_box(a: Point, b: Point) -> Rect {
    let (a, b) = (a.pixel(), b.pixel());
    Rect::from_corners(
        a.0.min(b.0),
        a.1.min(b.1),
        a.0.max(b.0) + 1,
        a.1.max(b.1) + 1,
    )
    .expect("a box covers at least one pixel")
}

/// The frame after a drag; Shift keeps the frame's ratio on corner grips.
fn dragged(frame: RectF, d: &Drag, shift: bool) -> RectF {
    let (dx, dy) = (d.end.x - d.start.x, d.end.y - d.start.y);
    if shift && frame.h.abs() > 0.0 {
        resize_keeping_ratio(frame, dx, dy, d.grip, (frame.w / frame.h).abs())
    } else {
        resize_or_move(frame, dx, dy, d.grip)
    }
}

impl Tool for ShapeTool {
    fn pointer_down(&mut self, ctx: &mut ToolContext, p: Point, button: Button) {
        if let State::Editing { frame, drag, .. } = &mut self.state {
            let grip = match_grip(frame.normalized(), p, ctx.settings.screen_scale);
            if grip != Grip::None {
                *drag = Some(Drag {
                    grip,
                    start: p,
                    end: p,
                });
                return;
            }
        }
        self.kind = ctx.settings.shape;
        self.state = State::Drawing {
            start: p,
            end: p,
            button,
        };
        self.redraw(ctx);
    }

    fn pointer_move(&mut self, ctx: &mut ToolContext, p: Point) {
        match &mut self.state {
            State::Idle => return,
            State::Drawing { end, .. } => *end = p,
            State::Editing { drag, .. } => match drag {
                Some(d) => d.end = p,
                None => return,
            },
        }
        self.redraw(ctx);
    }

    fn pointer_up(&mut self, ctx: &mut ToolContext, p: Point) -> Outcome {
        self.pointer_move(ctx, p);
        let shift = ctx.settings.shift;
        self.state = match std::mem::replace(&mut self.state, State::Idle) {
            State::Idle => State::Idle,
            State::Drawing { start, end, button } => {
                let end = if shift {
                    constrain_box(start, end, 1.0)
                } else {
                    end
                };
                let rect = drawn_box(start, end);
                // A click without a drag draws nothing, as in MS Paint.
                if rect.w < 2 && rect.h < 2 {
                    State::Idle
                } else {
                    State::Editing {
                        frame: RectF::from_rect(rect),
                        orientation: Orientation::default(),
                        button,
                        drag: None,
                    }
                }
            }
            State::Editing {
                frame,
                orientation,
                button,
                drag,
            } => State::Editing {
                frame: match &drag {
                    Some(d) => RectF::from_rect(dragged(frame, d, shift).round()),
                    None => frame,
                },
                orientation,
                button,
                drag: None,
            },
        };
        self.redraw(ctx);
        Outcome::Keep
    }

    fn finish(&mut self, ctx: &mut ToolContext) {
        self.redraw(ctx);
    }

    fn refresh(&mut self, ctx: &mut ToolContext) {
        self.redraw(ctx);
    }

    fn has_drawing(&self) -> bool {
        self.is_editing()
    }

    fn resets_at(&self, p: Point, settings: &Settings) -> bool {
        match &self.state {
            State::Editing { frame, .. } => {
                match_grip(frame.normalized(), p, settings.screen_scale) == Grip::None
            }
            _ => false,
        }
    }

    fn clean(&mut self) {
        self.state = State::Idle;
    }

    fn overlay(&self) -> Overlay {
        // The frame shown is the one being drawn (no grips yet) or the
        // editable shape's (with grips).
        let grips = self.is_editing();
        match self.current(self.shift) {
            Some((rect, _, _)) => {
                let frame = RectF::from_rect(rect);
                Overlay {
                    frame: Some(frame),
                    grips,
                    outline: Vec::new(),
                    size: Some((frame.w, frame.h)),
                    handles: Vec::new(),
                }
            }
            None => Overlay::default(),
        }
    }

    fn as_shape(&mut self) -> Option<&mut ShapeTool> {
        Some(self)
    }
}

#[cfg(test)]
#[path = "tool_tests.rs"]
mod tests;
