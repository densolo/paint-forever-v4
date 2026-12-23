//! Operations on the whole image, and stamping text into it.

use super::patch::{Patch, PatchError};
use super::Document;
use crate::pixels::bitmap::Bitmap;
use crate::pixels::color::Rgba;
use crate::pixels::geom::{union_into, Rect};
use crate::pixels::ops::{self, Rotation};

impl Document {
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
}
