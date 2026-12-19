//! The document: committed image, preview layer, active tool, settings,
//! and change tracking for the display and for persistence.
//!
//! The undo history lives in the web layer. The document hands it a
//! `Patch` for every commit (`take_patch`) and applies patches it gets back
//! (`apply_patch`).

use std::collections::VecDeque;

use crate::bitmap::Bitmap;
use crate::color::Rgba;
use crate::geom::{union_into, Point, Rect};
use crate::layer::Layer;
use crate::patch::{Patch, PatchError};
use crate::tools::{make_tool, Button, Outcome, Settings, Tool, ToolContext, ToolId};

pub struct Document {
    /// The committed picture, opaque.
    image: Layer,
    /// The active tool's work in progress, transparent where untouched.
    preview: Layer,
    tool: Box<dyn Tool>,
    tool_id: ToolId,
    settings: Settings,
    /// Patches of commits not yet taken by the history.
    outbox: VecDeque<Patch>,
    /// True between `begin_stroke` and `end_stroke` / `cancel`.
    in_gesture: bool,
    /// Bumped on every visible change.
    version: u32,
    /// Union of the changes not yet taken by the display.
    dirty: Option<Rect>,
    /// Union of the image changes not yet taken by persistence.
    image_changes: Option<Rect>,
}

impl Document {
    pub fn new(width: u32, height: u32) -> Document {
        let tool_id = ToolId::Dab;
        Document {
            image: Layer::new(width, height, Rgba::WHITE),
            preview: Layer::new(width, height, Rgba::TRANSPARENT),
            tool: make_tool(tool_id),
            tool_id,
            settings: Settings::default(),
            outbox: VecDeque::new(),
            in_gesture: false,
            version: 0,
            dirty: None,
            image_changes: None,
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

    /// True between `begin_stroke` and `end_stroke` / `cancel`.
    pub fn in_gesture(&self) -> bool {
        self.in_gesture
    }

    pub fn version(&self) -> u32 {
        self.version
    }

    /// Returns the area changed since the last call, and forgets it.
    pub fn take_dirty(&mut self) -> Option<Rect> {
        self.dirty.take()
    }

    /// Returns the image area changed by commits and patches since the last
    /// call, and forgets it. Persistence uses it to save only changed tiles.
    pub fn take_image_changes(&mut self) -> Option<Rect> {
        self.image_changes.take()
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
        self.replace_tool(make_tool(id));
        self.tool_id = id;
    }

    /// Installs a tool instance directly (tests use tools the JS API can't
    /// select), with the same lifecycle as `set_tool`.
    #[cfg(test)]
    pub(crate) fn set_tool_instance(&mut self, tool: Box<dyn Tool>) {
        self.replace_tool(tool);
    }

    fn replace_tool(&mut self, tool: Box<dyn Tool>) {
        self.settle();
        self.tool.clean();
        self.tool = tool;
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

    /// Drops the work in progress; nothing reaches the image.
    pub fn cancel(&mut self) {
        self.in_gesture = false;
        self.tool.clean();
        self.preview.clear();
        self.collect_preview_damage();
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

    // --- Patches -----------------------------------------------------------------

    /// The oldest commit patch not yet taken, if any.
    pub fn take_patch(&mut self) -> Option<Patch> {
        self.outbox.pop_front()
    }

    /// Applies a patch (undo or redo): settles first, swaps the patch's
    /// pixels into the image, and returns the patch that reverts it.
    ///
    /// Callers drain `take_patch` after `settle` and before this call, so a
    /// commit made by the settle is recorded before the patch is applied.
    pub fn apply_patch(&mut self, mut patch: Patch) -> Result<Patch, PatchError> {
        self.check(&patch)?;
        self.settle();
        self.image
            .bitmap_mut()
            .swap_rect(patch.rect, &mut patch.pixels);
        self.image.mark_damage(Some(patch.rect));
        union_into(&mut self.image_changes, Some(patch.rect));
        self.collect_image_damage();
        Ok(patch)
    }

    /// Writes saved pixels into the image without creating a patch (used to
    /// restore a document after a reload).
    pub fn write_image(&mut self, patch: &Patch) -> Result<(), PatchError> {
        self.check(patch)?;
        self.image
            .bitmap_mut()
            .write_rect(patch.rect, &patch.pixels);
        self.image.mark_damage(Some(patch.rect));
        self.collect_image_damage();
        Ok(())
    }

    fn check(&self, patch: &Patch) -> Result<(), PatchError> {
        if self.image.bitmap().clip(patch.rect) != Some(patch.rect) {
            return Err(PatchError::OutOfBounds);
        }
        if patch.pixels.len() != patch.rect.area() * 4 {
            return Err(PatchError::WrongSize);
        }
        Ok(())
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

    /// Bakes the preview into the image and records a patch
    /// (Swift's `InstrumentUtils.persistInstrument`).
    fn commit(&mut self) {
        self.with_tool(|tool, ctx| tool.finish(ctx));
        if let Some(rect) = self.preview.content() {
            let before = self.image.bitmap().copy_rect(rect);
            self.image
                .bitmap_mut()
                .blend_from(self.preview.bitmap(), rect);
            self.image.mark(Some(rect));
            union_into(&mut self.image_changes, Some(rect));
            self.outbox.push_back(Patch {
                rect,
                pixels: before,
            });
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
