//! Handing patches to the undo history, applying them, and restoring saved pixels.

use super::patch::{Patch, PatchError};
use super::Document;
use crate::pixels::bitmap::Bitmap;
use crate::pixels::geom::union_into;

impl Document {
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
}
