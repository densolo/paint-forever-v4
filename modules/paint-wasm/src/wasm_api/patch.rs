//! The patch object handed to JS.

use wasm_bindgen::prelude::*;

use crate::geom::Rect;
use crate::patch::Patch as CorePatch;

/// A commit's patch: a rectangle and the pixels it held before the commit.
/// The web layer's history stores it and hands it back to `apply_patch`.
#[wasm_bindgen]
pub struct Patch {
    rect: Rect,
    pixels: Vec<u8>,
}

#[wasm_bindgen]
impl Patch {
    #[wasm_bindgen(getter)]
    pub fn x(&self) -> i32 {
        self.rect.x
    }

    #[wasm_bindgen(getter)]
    pub fn y(&self) -> i32 {
        self.rect.y
    }

    #[wasm_bindgen(getter)]
    pub fn w(&self) -> i32 {
        self.rect.w
    }

    #[wasm_bindgen(getter)]
    pub fn h(&self) -> i32 {
        self.rect.h
    }

    /// The pixels (RGBA rows, `w * h * 4` bytes), copied into a JS array.
    #[wasm_bindgen(getter)]
    pub fn pixels(&self) -> Vec<u8> {
        self.pixels.clone()
    }
}

impl From<CorePatch> for Patch {
    fn from(patch: CorePatch) -> Patch {
        Patch {
            rect: patch.rect,
            pixels: patch.pixels,
        }
    }
}

/// Builds a core patch from JS values; `None` for an empty rectangle.
pub(super) fn core_patch(x: i32, y: i32, w: i32, h: i32, pixels: Vec<u8>) -> Option<CorePatch> {
    Rect::new(x, y, w, h).map(|rect| CorePatch { rect, pixels })
}
