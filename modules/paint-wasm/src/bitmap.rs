//! RGBA pixel buffers and layers with change tracking.

use crate::color::Rgba;
use crate::geom::{union_into, Rect};

/// An RGBA bitmap: 8 bits per channel, unpremultiplied, top-left origin,
/// rows stored top to bottom without padding.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Bitmap {
    width: u32,
    height: u32,
    data: Vec<u8>,
}

impl Bitmap {
    pub fn new(width: u32, height: u32, fill: Rgba) -> Bitmap {
        let data = fill.0.repeat(width as usize * height as usize);
        Bitmap {
            width,
            height,
            data,
        }
    }

    pub fn width(&self) -> u32 {
        self.width
    }

    pub fn height(&self) -> u32 {
        self.height
    }

    pub fn data(&self) -> &[u8] {
        &self.data
    }

    pub fn bounds(&self) -> Rect {
        Rect {
            x: 0,
            y: 0,
            w: self.width as i32,
            h: self.height as i32,
        }
    }

    /// Clips `rect` to the bitmap; `None` if nothing is left.
    pub fn clip(&self, rect: Rect) -> Option<Rect> {
        rect.intersect(&self.bounds())
    }

    fn index(&self, x: i32, y: i32) -> Option<usize> {
        if x < 0 || y < 0 || x as u32 >= self.width || y as u32 >= self.height {
            return None;
        }
        Some((y as usize * self.width as usize + x as usize) * 4)
    }

    pub fn get(&self, x: i32, y: i32) -> Option<Rgba> {
        let i = self.index(x, y)?;
        Some(Rgba(self.data[i..i + 4].try_into().unwrap()))
    }

    /// Writes a pixel; returns false (and does nothing) outside the bitmap.
    pub fn set(&mut self, x: i32, y: i32, color: Rgba) -> bool {
        match self.index(x, y) {
            Some(i) => {
                self.data[i..i + 4].copy_from_slice(&color.0);
                true
            }
            None => false,
        }
    }

    /// Byte range of one row segment of a rect already clipped to the bitmap.
    fn row_range(&self, rect: &Rect, row: i32) -> std::ops::Range<usize> {
        let start = ((rect.y + row) as usize * self.width as usize + rect.x as usize) * 4;
        start..start + rect.w as usize * 4
    }

    pub fn fill_rect(&mut self, rect: Rect, color: Rgba) {
        let Some(rect) = self.clip(rect) else { return };
        for row in 0..rect.h {
            let range = self.row_range(&rect, row);
            for px in self.data[range].chunks_exact_mut(4) {
                px.copy_from_slice(&color.0);
            }
        }
    }

    /// Copies the pixels of a clipped rect into a new tightly packed buffer.
    pub fn copy_rect(&self, rect: Rect) -> Vec<u8> {
        let mut out = Vec::with_capacity(rect.area() * 4);
        for row in 0..rect.h {
            out.extend_from_slice(&self.data[self.row_range(&rect, row)]);
        }
        out
    }

    /// Swaps the pixels of a clipped rect with `buffer` (as produced by
    /// `copy_rect` for the same rect). Afterwards `buffer` holds the old pixels.
    pub fn swap_rect(&mut self, rect: Rect, buffer: &mut [u8]) {
        assert_eq!(buffer.len(), rect.area() * 4, "buffer does not match rect");
        let row_bytes = rect.w as usize * 4;
        for row in 0..rect.h {
            let range = self.row_range(&rect, row);
            let start = row as usize * row_bytes;
            self.data[range].swap_with_slice(&mut buffer[start..start + row_bytes]);
        }
    }

    /// Composites `src` over `self` inside `rect`. Both bitmaps must have the
    /// same size.
    pub fn blend_from(&mut self, src: &Bitmap, rect: Rect) {
        assert_eq!(
            (self.width, self.height),
            (src.width, src.height),
            "blend_from needs bitmaps of the same size"
        );
        let Some(rect) = self.clip(rect) else { return };
        for row in 0..rect.h {
            let range = self.row_range(&rect, row);
            let src_row = &src.data[range.clone()];
            let dst_row = &mut self.data[range];
            for (d, s) in dst_row.chunks_exact_mut(4).zip(src_row.chunks_exact(4)) {
                let s = Rgba(s.try_into().unwrap());
                let out = s.over(Rgba(d.try_into().unwrap()));
                d.copy_from_slice(&out.0);
            }
        }
    }
}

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
#[path = "bitmap_tests.rs"]
mod tests;
