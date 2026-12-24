//! The document: committed image, preview layer, active tool, settings,
//! and change tracking for the display and for persistence.
//!
//! The undo history lives in the web layer. The document hands it a
//! `Patch` for every commit (`take_patch`) and applies patches it gets back
//! (`apply_patch`).
//!
//! This file holds the struct, read access and what the rest shares; the
//! commands are in the files next to it, one `impl Document` block each.

mod gestures;
mod image_ops;
pub mod patch;
mod patches;
mod selection;
mod settings;

use std::collections::VecDeque;

use crate::pixels::bitmap::Bitmap;
use crate::pixels::color::Rgba;
use crate::pixels::geom::{union_into, Rect};
use crate::pixels::layer::Layer;
use crate::tools::{make_tool, Event, Overlay, SelectionTool, Settings, Tool, ToolContext, ToolId};
use patch::Patch;

pub struct Document {
    /// The committed picture; opaque unless parts were cleared or opened so.
    image: Layer,
    /// The active tool's work in progress, transparent where untouched.
    preview: Layer,
    tool: Box<dyn Tool>,
    tool_id: ToolId,
    settings: Settings,
    /// Patches of commits not yet taken by the history.
    outbox: VecDeque<Patch>,
    /// Non-pixel results of tools (a picked color) not yet taken.
    events: Vec<Event>,
    /// True between `begin_stroke` and `end_stroke` / `cancel`.
    in_gesture: bool,
    /// Counts gestures; seeds tools that need randomness.
    gestures: u64,
    /// Bumped on every visible change.
    version: u32,
    /// Bumped whenever the tool overlay may have changed.
    overlay_version: u32,
    /// Union of the changes not yet taken by the display.
    dirty: Option<Rect>,
    /// The part of `dirty` where the image itself changed, not only the
    /// preview above it.
    image_dirty: Option<Rect>,
    /// Union of the image changes not yet taken by persistence.
    image_changes: Option<Rect>,
}

impl Document {
    pub fn new(width: u32, height: u32) -> Document {
        let tool_id = ToolId::Pencil;
        Document {
            image: Layer::new(width.max(1), height.max(1), Rgba::WHITE),
            preview: Layer::new(width.max(1), height.max(1), Rgba::TRANSPARENT),
            tool: make_tool(tool_id),
            tool_id,
            settings: Settings::default(),
            outbox: VecDeque::new(),
            events: Vec::new(),
            in_gesture: false,
            gestures: 0,
            version: 0,
            overlay_version: 0,
            dirty: None,
            image_dirty: None,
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

    /// The committed pixels of `rect` without what the preview cuts, for the
    /// display to show under the preview; `None` while nothing is cut.
    pub fn cut_image(&self, rect: Rect) -> Option<Bitmap> {
        let rect = self.image.bitmap().clip(rect)?;
        if !self.preview.is_cutting() {
            return None;
        }
        let mut out = self.image.bitmap().crop(rect, Rgba::TRANSPARENT);
        for y in 0..rect.h {
            if let Some(amounts) = self.preview.cut_row(rect.y + y, rect.x, rect.right()) {
                out.cut_row(0, y, amounts);
            }
        }
        Some(out)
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

    /// True while some work is not in the image yet: a stroke in progress,
    /// or tool work that the next commit would write (an editable line or
    /// shape, a moved selection). The image alone doesn't describe the
    /// document then, so saving waits.
    pub fn has_pending_work(&self) -> bool {
        self.in_gesture || self.tool.has_drawing()
    }

    pub fn version(&self) -> u32 {
        self.version
    }

    /// Changes whenever `overlay()` may return something new.
    pub fn overlay_version(&self) -> u32 {
        self.overlay_version
    }

    /// What the web layer draws for the active tool (selection frame,
    /// outline, size for the status bar).
    pub fn overlay(&self) -> Overlay {
        self.tool.overlay()
    }

    /// Returns the area changed since the last call, and forgets it.
    pub fn take_dirty(&mut self) -> Option<Rect> {
        self.dirty.take()
    }

    /// The area where the image layer changed since the last call; a dragged
    /// selection changes only the preview, so the image needn't be redrawn.
    pub fn take_image_dirty(&mut self) -> Option<Rect> {
        self.image_dirty.take()
    }

    /// Returns the image area changed by commits and patches since the last
    /// call, and forgets it. Persistence uses it to save only changed tiles.
    /// After a size change it covers the whole image.
    pub fn take_image_changes(&mut self) -> Option<Rect> {
        self.image_changes.take()
    }

    /// Returns the tool events since the last call (a picked color).
    pub fn take_events(&mut self) -> Vec<Event> {
        std::mem::take(&mut self.events)
    }

    // --- Internals ---------------------------------------------------------------

    /// Runs a tool callback with a context, then collects the preview damage.
    fn with_tool<R>(&mut self, f: impl FnOnce(&mut dyn Tool, &mut ToolContext) -> R) -> R {
        let mut ctx = ToolContext {
            image: self.image.bitmap(),
            preview: &mut self.preview,
            settings: &self.settings,
            events: &mut self.events,
            seed: self.gestures,
        };
        let result = f(self.tool.as_mut(), &mut ctx);
        self.collect_preview_damage();
        self.overlay_version = self.overlay_version.wrapping_add(1);
        result
    }

    /// Runs a callback on the selection tool, if it is the active tool.
    fn with_selection(&mut self, f: impl FnOnce(&mut SelectionTool, &mut ToolContext)) {
        self.with_tool(|tool, ctx| {
            if let Some(selection) = tool.as_selection() {
                f(selection, ctx);
            }
        });
    }

    fn ensure_selection_tool(&mut self) {
        if !matches!(self.tool_id, ToolId::RectSelect | ToolId::FreeSelect) {
            self.set_tool(ToolId::RectSelect);
        } else {
            self.settle();
        }
    }

    fn refresh_tool(&mut self) {
        if !self.in_gesture {
            self.with_tool(|tool, ctx| tool.refresh(ctx));
        }
    }

    fn cancel_gesture(&mut self) {
        if self.in_gesture {
            self.cancel();
        }
    }

    /// Bakes the preview into the image (removes what it cuts, then blends it
    /// over) and records a patch
    /// (Swift's `InstrumentUtils.persistInstrument`).
    fn commit(&mut self) {
        self.with_tool(|tool, ctx| tool.finish(ctx));
        if let Some(rect) = self.preview.content() {
            let before = self.image.bitmap().copy_rect(rect);
            for y in rect.y..rect.bottom() {
                if let Some(amounts) = self.preview.cut_row(y, rect.x, rect.right()) {
                    self.image.bitmap_mut().cut_row(rect.x, y, amounts);
                }
            }
            self.image
                .bitmap_mut()
                .blend_from(self.preview.bitmap(), rect);
            self.image.mark(Some(rect));
            union_into(&mut self.image_changes, Some(rect));
            self.outbox.push_back(Patch::region(rect, before));
        }
        self.tool.clean();
        self.preview.clear();
        self.collect_preview_damage();
        self.collect_image_damage();
        self.overlay_version = self.overlay_version.wrapping_add(1);
    }

    /// Replaces the whole image (size included), recording the old one as a
    /// whole-image patch when `record` is set.
    fn replace_image(&mut self, image: Bitmap, record: bool) {
        self.settle();
        let old = self.swap_image(image);
        if record {
            self.outbox.push_back(Patch {
                rect: old.bounds(),
                pixels: old.into_data(),
                whole: true,
            });
        }
    }

    /// Puts `image` in place of the current one and returns the old one.
    fn swap_image(&mut self, image: Bitmap) -> Bitmap {
        let (w, h) = (image.width(), image.height());
        let old = std::mem::replace(&mut self.image, Layer::from_bitmap(image));
        self.preview = Layer::new(w, h, Rgba::TRANSPARENT);
        self.tool.clean();
        let full = self.image.bitmap().bounds();
        // A size change makes every earlier rectangle meaningless.
        self.dirty = Some(full);
        self.image_dirty = Some(full);
        self.image_changes = Some(full);
        self.version = self.version.wrapping_add(1);
        self.overlay_version = self.overlay_version.wrapping_add(1);
        old.into_bitmap()
    }

    fn collect_preview_damage(&mut self) {
        let damage = self.preview.take_damage();
        self.add_dirty(damage);
    }

    fn collect_image_damage(&mut self) {
        let damage = self.image.take_damage();
        union_into(&mut self.image_dirty, damage);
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
#[path = "mod_tests.rs"]
mod tests;
