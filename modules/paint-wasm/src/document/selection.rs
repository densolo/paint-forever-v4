//! Selection commands: select, delete, copy, crop and paste.

use super::Document;
use crate::pixels::bitmap::Bitmap;
use crate::pixels::geom::{Point, Rect};

impl Document {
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
}
