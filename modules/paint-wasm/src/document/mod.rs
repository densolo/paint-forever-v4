//! The document: committed image, preview layer, active tool, settings,
//! and change tracking for the display and for persistence.
//!
//! The undo history lives in the web layer. The document hands it a
//! `Patch` for every commit (`take_patch`) and applies patches it gets back
//! (`apply_patch`).

pub mod patch;

use std::collections::VecDeque;

use crate::pixels::bitmap::Bitmap;
use crate::pixels::color::Rgba;
use crate::pixels::geom::{union_into, Point, Rect};
use crate::pixels::layer::Layer;
use crate::pixels::ops::{self, Rotation};
use crate::tools::{
    make_tool, BrushStyle, Button, Event, Outcome, Overlay, SelectionTool, Settings, ShapeKind,
    ShapePaint, Tool, ToolContext, ToolId,
};
use patch::{Patch, PatchError};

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

    // --- Settings ------------------------------------------------------------

    pub fn set_primary(&mut self, color: Rgba) {
        self.settings.primary = color;
        self.refresh_tool();
    }

    pub fn set_secondary(&mut self, color: Rgba) {
        self.settings.secondary = color;
        self.refresh_tool();
    }

    pub fn set_line_thickness(&mut self, thickness: u32) {
        self.settings.line_thickness = thickness.max(1);
        self.refresh_tool();
    }

    pub fn set_eraser_thickness(&mut self, thickness: u32) {
        self.settings.eraser_thickness = thickness.max(1);
    }

    pub fn set_brush_thickness(&mut self, thickness: u32) {
        self.settings.brush_thickness = thickness.max(1);
    }

    /// Selects a brush style. Like Swift's `setupBrush`, a size the style
    /// doesn't offer becomes the style's first size.
    pub fn set_brush(&mut self, style: BrushStyle) {
        self.settings.brush = style;
        if !style.thicknesses().contains(&self.settings.brush_thickness) {
            self.settings.brush_thickness = style.thicknesses()[0];
        }
    }

    /// Selects the shape the shape tool draws next. An editable shape is
    /// committed first, like a tool switch.
    pub fn set_shape(&mut self, kind: ShapeKind) {
        if self.tool_id == ToolId::Shape {
            self.settle();
        }
        self.settings.shape = kind;
    }

    /// The Outline and Fill menus; an editable shape follows them.
    pub fn set_shape_outline(&mut self, paint: ShapePaint) {
        self.settings.outline = paint;
        self.refresh_tool();
    }

    pub fn set_shape_fill(&mut self, paint: ShapePaint) {
        self.settings.fill = paint;
        self.refresh_tool();
    }

    /// Whether Shift is held. It takes effect on the next pointer event.
    pub fn set_shift(&mut self, on: bool) {
        self.settings.shift = on;
    }

    pub fn set_transparent_selection(&mut self, on: bool) {
        self.settings.transparent_selection = on;
        self.refresh_tool();
    }

    /// Image pixels per screen pixel (1 / zoom), for grip sizes.
    pub fn set_screen_scale(&mut self, scale: f64) {
        if scale.is_finite() && scale > 0.0 {
            self.settings.screen_scale = scale;
        }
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
        self.preview.clear();
        self.collect_preview_damage();
        self.tool = tool;
        self.overlay_version = self.overlay_version.wrapping_add(1);
    }

    // --- Gestures ------------------------------------------------------------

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

    // --- Selection commands ------------------------------------------------------

    pub fn has_selection(&mut self) -> bool {
        self.tool.as_selection().is_some_and(|s| s.has_selection())
    }

    /// Selects the whole image with the rectangle selection tool (Swift's
    /// `SelectAllCommand`).
    pub fn select_all(&mut self) {
        self.ensure_selection_tool();
        self.with_selection(|s, ctx| s.select_all(ctx));
    }

    /// Selects a rectangle with the rectangle selection tool.
    pub fn select_rect(&mut self, rect: Rect) {
        self.ensure_selection_tool();
        self.with_selection(|s, ctx| s.select_rect(ctx, rect));
    }

    /// Deletes the selected pixels: the area becomes the secondary color, as
    /// one undo step (Swift's `CutCommand.deleteSelection`).
    pub fn delete_selection(&mut self) {
        if !self.has_selection() {
            return;
        }
        self.with_selection(|s, ctx| s.delete(ctx));
        self.commit();
    }

    /// The selected pixels as shown (for Copy and Cut). Free-form selections
    /// are transparent outside the outline.
    pub fn copy_selection(&mut self) -> Option<Bitmap> {
        self.tool.as_selection()?.render(None)
    }

    /// Makes the selection the whole image (Swift's `CropOperation`), as one
    /// undo step. Parts outside a free-form outline become the secondary
    /// color.
    pub fn crop(&mut self) {
        let secondary = self.settings.secondary;
        let Some(pixels) = self.tool.as_selection().and_then(|s| s.render(None)) else {
            return;
        };
        let mut cropped = Bitmap::new(pixels.width(), pixels.height(), secondary);
        cropped.blend_from(&pixels, cropped.bounds());
        // The selection's own pending move is replaced by the crop.
        self.cancel_gesture();
        self.tool.clean();
        self.preview.clear();
        self.collect_preview_damage();
        self.replace_image(cropped, true);
    }

    /// Places pixels as a floating selection at `at`, switching to the
    /// rectangle selection tool (Paste, and the committed text box).
    pub fn paste(&mut self, pixels: Bitmap, at: Point) {
        self.ensure_selection_tool();
        self.with_selection(|s, ctx| s.paste(ctx, pixels, at));
    }

    /// Blends pixels into the image at `rect` as one undo step (the text
    /// tool's rendered text box).
    pub fn stamp(&mut self, rect: Rect, pixels: &[u8]) -> Result<(), PatchError> {
        if pixels.len() != rect.area() * 4 {
            return Err(PatchError::WrongSize);
        }
        self.settle();
        let Some(src) = Bitmap::from_data(rect.w as u32, rect.h as u32, pixels.to_vec()) else {
            return Err(PatchError::WrongSize);
        };
        let Some(inside) = self.image.bitmap().clip(rect) else {
            return Ok(());
        };
        let before = self.image.bitmap().copy_rect(inside);
        let bitmap = self.image.bitmap_mut();
        for y in inside.y..inside.bottom() {
            for x in inside.x..inside.right() {
                if let Some(c) = src.get(x - rect.x, y - rect.y) {
                    bitmap.blend(x, y, c);
                }
            }
        }
        self.image.mark(Some(inside));
        union_into(&mut self.image_changes, Some(inside));
        self.outbox.push_back(Patch::region(inside, before));
        self.collect_image_damage();
        Ok(())
    }

    // --- Image operations ----------------------------------------------------------

    /// Rotates or flips the selection if there is one, else the image.
    pub fn rotate(&mut self, kind: Rotation) {
        if self.has_selection() {
            self.with_selection(|s, ctx| s.transform(ctx, |b| ops::rotate(b, kind)));
            return;
        }
        if self.tool.as_shape().is_some_and(|s| s.is_editing()) {
            self.cancel_gesture();
            self.with_tool(|tool, ctx| {
                if let Some(shape) = tool.as_shape() {
                    shape.rotate(ctx, kind);
                }
            });
            return;
        }
        let rotated = ops::rotate(self.image.bitmap(), kind);
        self.replace_image(rotated, true);
    }

    /// The Resize dialog: scales the selection if there is one, else the
    /// image.
    pub fn resize(&mut self, width: u32, height: u32) {
        if self.has_selection() {
            self.with_selection(|s, ctx| s.resize_to(ctx, width as f64, height as f64));
            return;
        }
        if (width, height) == (self.width(), self.height()) {
            return;
        }
        let scaled = ops::scale(self.image.bitmap(), width, height);
        self.replace_image(scaled, true);
    }

    /// The Skew part of the Resize dialog, in degrees.
    pub fn skew(&mut self, horizontal: f64, vertical: f64) {
        if horizontal == 0.0 && vertical == 0.0 {
            return;
        }
        self.settle();
        let skewed = ops::skew(self.image.bitmap(), horizontal, vertical, self.background());
        self.replace_image(skewed, true);
    }

    /// Changes the canvas size, keeping the picture at the top-left (the
    /// canvas grips).
    pub fn set_canvas_size(&mut self, width: u32, height: u32) {
        if (width, height) == (self.width(), self.height()) {
            return;
        }
        self.settle();
        let resized = ops::canvas_size(self.image.bitmap(), width, height, self.background());
        self.replace_image(resized, true);
    }

    /// What new area of a growing picture gets: white, or nothing when Color 2
    /// is transparent.
    fn background(&self) -> Rgba {
        if self.settings.secondary.is_transparent() {
            Rgba::TRANSPARENT
        } else {
            Rgba::WHITE
        }
    }

    /// Replaces the document with an opened image or a new blank one. No
    /// patch: the web layer starts a new history.
    pub fn load_image(&mut self, image: Bitmap) {
        self.cancel_gesture();
        self.tool.clean();
        self.replace_image(image, false);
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
        if patch.whole {
            let image = Bitmap::from_data(patch.rect.w as u32, patch.rect.h as u32, patch.pixels)
                .ok_or(PatchError::WrongSize)?;
            let old = self.swap_image(image);
            let rect = old.bounds();
            return Ok(Patch {
                rect,
                pixels: old.into_data(),
                whole: true,
            });
        }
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
        if patch.whole {
            return Err(PatchError::OutOfBounds);
        }
        self.check(patch)?;
        self.image
            .bitmap_mut()
            .write_rect(patch.rect, &patch.pixels);
        self.image.mark_damage(Some(patch.rect));
        self.collect_image_damage();
        Ok(())
    }

    fn check(&self, patch: &Patch) -> Result<(), PatchError> {
        if patch.whole {
            if patch.rect.x != 0 || patch.rect.y != 0 {
                return Err(PatchError::OutOfBounds);
            }
        } else if self.image.bitmap().clip(patch.rect) != Some(patch.rect) {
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
