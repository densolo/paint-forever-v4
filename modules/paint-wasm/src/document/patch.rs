//! Patches: the unit of change the undo history works with.
//!
//! A commit produces a patch holding the pixels its rectangle had *before*
//! the commit. Applying a patch swaps its pixels into the image and returns
//! the pixels it replaced, which is the patch that reverts it. So undo and
//! redo are both "apply the stored patch, keep what comes back".
//!
//! The history itself (stacks, budget, persistence) lives in the web layer.

use std::fmt;

use crate::pixels::geom::Rect;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Patch {
    pub rect: Rect,
    /// RGBA, tightly packed rows, `rect.w * rect.h * 4` bytes.
    pub pixels: Vec<u8>,
    /// A whole-image patch: `rect` is `(0, 0, width, height)` of the image it
    /// holds, which may differ from the current size. Applying it replaces
    /// the whole image, size included (crop, rotate, resize, canvas size).
    pub whole: bool,
}

impl Patch {
    pub fn region(rect: Rect, pixels: Vec<u8>) -> Patch {
        Patch {
            rect,
            pixels,
            whole: false,
        }
    }
}

/// Why a patch (or restored pixels) can't be applied.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PatchError {
    /// The rectangle is not entirely inside the image.
    OutOfBounds,
    /// The buffer length is not `w * h * 4`.
    WrongSize,
}

impl fmt::Display for PatchError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            PatchError::OutOfBounds => write!(f, "patch rectangle is outside the image"),
            PatchError::WrongSize => write!(f, "patch buffer does not match its rectangle"),
        }
    }
}

impl std::error::Error for PatchError {}
