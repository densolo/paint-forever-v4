//! A bitmap with change tracking, for the document's image and preview.

use crate::pixels::bitmap::Bitmap;
use crate::pixels::color::Rgba;
use crate::pixels::geom::{union_into, Rect};

/// A bitmap plus two change rectangles:
/// - `content`: everything painted since the last `clear`, which is what a
///   commit blends and what an undo step stores;
/// - `damage`: everything changed since the display last took it.
///
/// The preview also has a cut mask: how much of the image below a commit
/// removes from each pixel before it blends the bitmap (drawing with the
/// transparent color, the hole a moved selection leaves).
#[derive(Clone, Debug)]
pub struct Layer {
    bitmap: Bitmap,
    content: Option<Rect>,
    damage: Option<Rect>,
    /// One byte per pixel, empty until the first cut.
    cut: Vec<u8>,
    /// Whether `cut` holds anything since the last `clear`.
    cutting: bool,
}

impl Layer {
    pub fn new(width: u32, height: u32, fill: Rgba) -> Layer {
        Layer {
            bitmap: Bitmap::new(width, height, fill),
            content: None,
            damage: None,
            cut: Vec::new(),
            cutting: false,
        }
    }

    /// A layer showing `bitmap`, with no content or damage recorded.
    pub fn from_bitmap(bitmap: Bitmap) -> Layer {
        Layer {
            bitmap,
            content: None,
            damage: None,
            cut: Vec::new(),
            cutting: false,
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

    /// Sets how much of the image below is removed at a pixel, and drops what
    /// the layer had there. The caller reports the changed area with `mark`.
    /// Returns false outside the layer.
    pub fn cut(&mut self, x: i32, y: i32, amount: u8) -> bool {
        if !self.bitmap.set(x, y, Rgba::TRANSPARENT) {
            return false;
        }
        let width = self.bitmap.width() as usize;
        if self.cut.is_empty() {
            self.cut = vec![0; width * self.bitmap.height() as usize];
        }
        self.cut[y as usize * width + x as usize] = amount;
        self.cutting = true;
        true
    }

    /// The cut amounts of row `y` from `x0` to `x1`, or `None` if nothing is
    /// cut. The range must be inside the layer.
    pub fn cut_row(&self, y: i32, x0: i32, x1: i32) -> Option<&[u8]> {
        let start = y as usize * self.bitmap.width() as usize;
        self.cutting
            .then(|| &self.cut[start + x0 as usize..start + x1 as usize])
    }

    pub fn is_cutting(&self) -> bool {
        self.cutting
    }

    /// Erases the content to transparent and forgets it. The erased area
    /// counts as damage.
    pub fn clear(&mut self) {
        if let Some(rect) = self.content.take() {
            self.bitmap.fill_rect(rect, Rgba::TRANSPARENT);
            if self.cutting {
                let width = self.bitmap.width() as usize;
                for y in rect.y..rect.bottom() {
                    let start = y as usize * width;
                    self.cut[start + rect.x as usize..start + rect.right() as usize].fill(0);
                }
                self.cutting = false;
            }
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
