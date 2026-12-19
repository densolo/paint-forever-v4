//! The document: committed image, preview layer, active tool, settings,
//! undo history, and change tracking for the display.

use crate::bitmap::Bitmap;
use crate::color::Rgba;
use crate::geom::{union_into, Point, Rect};
use crate::history::History;
use crate::layer::Layer;
use crate::tools::{make_tool, Button, Outcome, Settings, Tool, ToolContext, ToolId};

pub struct Document {
    /// The committed picture, opaque.
    image: Layer,
    /// The active tool's work in progress, transparent where untouched.
    preview: Layer,
    tool: Box<dyn Tool>,
    tool_id: ToolId,
    settings: Settings,
    history: History,
    /// True between `begin_stroke` and `end_stroke` / `cancel`.
    in_gesture: bool,
    /// Bumped on every visible change.
    version: u32,
    /// Union of the changes not yet taken by the display.
    dirty: Option<Rect>,
}

impl Document {
    pub fn new(width: u32, height: u32) -> Document {
        Document::with_history(width, height, History::default())
    }

    pub fn with_history(width: u32, height: u32, history: History) -> Document {
        let tool_id = ToolId::Dab;
        Document {
            image: Layer::new(width, height, Rgba::WHITE),
            preview: Layer::new(width, height, Rgba::TRANSPARENT),
            tool: make_tool(tool_id),
            tool_id,
            settings: Settings::default(),
            history,
            in_gesture: false,
            version: 0,
            dirty: None,
        }
    }

    // --- Read access -------------------------------------------------------

    pub fn width(&self) -> u32 {
        self.image.bitmap().width()
    }

    pub fn height(&self) -> u32 {
        self.image.bitmap().height()
    }

    pub fn image(&self) -> &Bitmap {
        self.image.bitmap()
    }

    pub fn preview(&self) -> &Bitmap {
        self.preview.bitmap()
    }

    pub fn settings(&self) -> &Settings {
        &self.settings
    }

    pub fn tool_id(&self) -> ToolId {
        self.tool_id
    }

    pub fn can_undo(&self) -> bool {
        self.history.can_undo()
    }

    pub fn can_redo(&self) -> bool {
        self.history.can_redo()
    }

    pub fn version(&self) -> u32 {
        self.version
    }

    /// Returns the area changed since the last call, and forgets it.
    pub fn take_dirty(&mut self) -> Option<Rect> {
        self.dirty.take()
    }

    // --- Settings ------------------------------------------------------------

    pub fn set_primary(&mut self, color: Rgba) {
        self.settings.primary = color;
    }

    pub fn set_secondary(&mut self, color: Rgba) {
        self.settings.secondary = color;
    }

    pub fn set_thickness(&mut self, thickness: u32) {
        self.settings.thickness = thickness.max(1);
    }

    /// Switches tools, committing the old tool's pending work first
    /// (Swift's `switchInstrument`). Selecting the active tool again also
    /// commits it.
    pub fn set_tool(&mut self, id: ToolId) {
        self.cancel_gesture();
        self.commit_pending();
        self.tool.clean();
        self.tool = make_tool(id);
        self.tool_id = id;
    }

    // --- Gestures ------------------------------------------------------------

    pub fn begin_stroke(&mut self, p: Point, button: Button) {
        // A new gesture without an end to the previous one (lost pointer-up)
        // drops the unfinished one.
        self.cancel_gesture();
        self.in_gesture = true;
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

    /// Drops the work in progress; nothing reaches the image or the history.
    pub fn cancel(&mut self) {
        self.in_gesture = false;
        self.tool.clean();
        self.preview.clear();
        self.collect_preview_damage();
    }

    // --- Undo ------------------------------------------------------------------

    /// Undoes the last committed step. A gesture in progress is cancelled
    /// first; pending work between gestures is committed first, so this
    /// undo removes it.
    pub fn undo(&mut self) -> bool {
        self.cancel_gesture();
        self.commit_pending();
        let rect = self.history.undo(self.image.bitmap_mut());
        self.image.mark_damage(rect);
        self.collect_image_damage();
        rect.is_some()
    }

    pub fn redo(&mut self) -> bool {
        self.cancel_gesture();
        self.commit_pending();
        let rect = self.history.redo(self.image.bitmap_mut());
        self.image.mark_damage(rect);
        self.collect_image_damage();
        rect.is_some()
    }

    // --- Internals ---------------------------------------------------------------

    /// Runs a tool callback with a context, then collects the preview damage.
    fn with_tool<R>(&mut self, f: impl FnOnce(&mut dyn Tool, &mut ToolContext) -> R) -> R {
        let mut ctx = ToolContext {
            image: self.image.bitmap(),
            preview: &mut self.preview,
            settings: &self.settings,
        };
        let result = f(self.tool.as_mut(), &mut ctx);
        self.collect_preview_damage();
        result
    }

    fn cancel_gesture(&mut self) {
        if self.in_gesture {
            self.cancel();
        }
    }

    fn commit_pending(&mut self) {
        if self.tool.has_drawing() {
            self.commit();
        }
    }

    /// Bakes the preview into the image as one undo step
    /// (Swift's `InstrumentUtils.persistInstrument`).
    fn commit(&mut self) {
        self.with_tool(|tool, ctx| tool.finish(ctx));
        if let Some(rect) = self.preview.content() {
            let before = self.image.bitmap().copy_rect(rect);
            self.image
                .bitmap_mut()
                .blend_from(self.preview.bitmap(), rect);
            self.image.mark(Some(rect));
            self.history.push(rect, before);
        }
        self.tool.clean();
        self.preview.clear();
        self.collect_preview_damage();
        self.collect_image_damage();
    }

    fn collect_preview_damage(&mut self) {
        let damage = self.preview.take_damage();
        self.add_dirty(damage);
    }

    fn collect_image_damage(&mut self) {
        let damage = self.image.take_damage();
        self.add_dirty(damage);
    }

    fn add_dirty(&mut self, rect: Option<Rect>) {
        if rect.is_some() {
            union_into(&mut self.dirty, rect);
            self.version = self.version.wrapping_add(1);
        }
    }
}

#[cfg(test)]
#[path = "document_tests.rs"]
mod tests;
