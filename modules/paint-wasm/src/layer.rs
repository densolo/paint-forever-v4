//! A bitmap with change tracking, for the document's image and preview.

use crate::bitmap::Bitmap;
use crate::color::Rgba;
use crate::geom::{union_into, Rect};

/// A bitmap plus two change rectangles:
/// - `content`: everything painted since the last `clear`, which is what a
///   commit blends and what an undo step stores;
/// - `damage`: everything changed since the display last took it.
#[derive(Clone, Debug)]
pub struct Layer {
    bitmap: Bitmap,
    content: Option<Rect>,
    damage: Option<Rect>,
}

impl Layer {
    pub fn new(width: u32, height: u32, fill: Rgba) -> Layer {
        Layer {
            bitmap: Bitmap::new(width, height, fill),
            content: None,
            damage: None,
        }
    }

    /// A layer showing `bitmap`, with no content or damage recorded.
    pub fn from_bitmap(bitmap: Bitmap) -> Layer {
        Layer {
            bitmap,
            content: None,
            damage: None,
        }
    }

    pub fn into_bitmap(self) -> Bitmap {
        self.bitmap
    }

    pub fn bitmap(&self) -> &Bitmap {
        &self.bitmap
    }

    /// Mutable access for whole-layer operations. The caller reports the
    /// changed area with `mark`.
    pub fn bitmap_mut(&mut self) -> &mut Bitmap {
        &mut self.bitmap
    }

    pub fn content(&self) -> Option<Rect> {
        self.content
    }

    /// Records a change in `rect` (clipped to the layer) as content and damage.
    pub fn mark(&mut self, rect: Option<Rect>) {
        let rect = rect.and_then(|r| self.bitmap.clip(r));
        union_into(&mut self.content, rect);
        union_into(&mut self.damage, rect);
    }

    /// Records a change for display only (undo and redo swap pixels, which
    /// is not new content).
    pub fn mark_damage(&mut self, rect: Option<Rect>) {
        let rect = rect.and_then(|r| self.bitmap.clip(r));
        union_into(&mut self.damage, rect);
    }

    pub fn set(&mut self, x: i32, y: i32, color: Rgba) {
        if self.bitmap.set(x, y, color) {
            self.mark(Rect::new(x, y, 1, 1));
        }
    }

    /// Erases the content to transparent and forgets it. The erased area
    /// counts as damage.
    pub fn clear(&mut self) {
        if let Some(rect) = self.content.take() {
            self.bitmap.fill_rect(rect, Rgba::TRANSPARENT);
            union_into(&mut self.damage, Some(rect));
        }
    }

    pub fn take_damage(&mut self) -> Option<Rect> {
        self.damage.take()
    }
}

#[cfg(test)]
#[path = "layer_tests.rs"]
mod tests;
