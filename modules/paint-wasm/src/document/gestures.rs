//! Pointer gestures: a stroke from press to release.

use super::Document;
use crate::pixels::geom::Point;
use crate::tools::{Button, Outcome};

impl Document {
    pub fn begin_stroke(&mut self, p: Point, button: Button) {
        // A new gesture without an end to the previous one (lost pointer-up)
        // drops the unfinished one.
        self.cancel_gesture();
        if self.tool.resets_at(p, &self.settings) {
            if self.tool.has_drawing() {
                self.commit();
            } else {
                self.tool.clean();
                self.preview.clear();
                self.collect_preview_damage();
            }
        }
        self.in_gesture = true;
        self.gestures = self.gestures.wrapping_add(1);
        self.with_tool(|tool, ctx| tool.pointer_down(ctx, p, button));
    }

    pub fn add_point(&mut self, p: Point) {
        if self.in_gesture {
            self.with_tool(|tool, ctx| tool.pointer_move(ctx, p));
        }
    }

    pub fn end_stroke(&mut self, p: Point) {
        if !self.in_gesture {
            return;
        }
        self.in_gesture = false;
        let outcome = self.with_tool(|tool, ctx| tool.pointer_up(ctx, p));
        if outcome == Outcome::Commit {
            self.commit();
        }
    }

    /// Lets the tool act while the button is held still (the airbrush).
    pub fn tick(&mut self) {
        if self.in_gesture {
            self.with_tool(|tool, ctx| tool.tick(ctx));
        }
    }

    /// Drops the work in progress; nothing reaches the image.
    pub fn cancel(&mut self) {
        self.in_gesture = false;
        self.tool.clean();
        self.preview.clear();
        self.collect_preview_damage();
        self.overlay_version = self.overlay_version.wrapping_add(1);
    }

    /// Brings the document to a stable state before history work: cancels a
    /// gesture in progress, and commits a tool's pending work between
    /// gestures (its patch lands in the outbox).
    pub fn settle(&mut self) {
        self.cancel_gesture();
        if self.tool.has_drawing() {
            self.commit();
        }
    }
}
