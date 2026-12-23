//! The patch object handed to JS.

use wasm_bindgen::prelude::*;

use crate::document::patch::Patch as CorePatch;
use crate::pixels::geom::Rect;

/// A commit's patch: a rectangle and the pixels it held before the commit.
/// The web layer's history stores it and hands it back to `apply_patch`.
#[wasm_bindgen]
pub struct Patch {
    inner: CorePatch,
}

#[wasm_bindgen]
impl Patch {
    #[wasm_bindgen(getter)]
    pub fn x(&self) -> i32 {
        self.inner.rect.x
    }

    #[wasm_bindgen(getter)]
    pub fn y(&self) -> i32 {
        self.inner.rect.y
    }

    #[wasm_bindgen(getter)]
    pub fn w(&self) -> i32 {
        self.inner.rect.w
    }

    #[wasm_bindgen(getter)]
    pub fn h(&self) -> i32 {
        self.inner.rect.h
    }

    /// A whole-image patch: `w` × `h` is the size of the image it holds, and
    /// applying it replaces the whole image (crop, rotate, resize).
    #[wasm_bindgen(getter)]
    pub fn whole(&self) -> bool {
        self.inner.whole
    }

    /// The pixels (RGBA rows, `w * h * 4` bytes), copied into a JS array.
    #[wasm_bindgen(getter)]
    pub fn pixels(&self) -> Vec<u8> {
        self.inner.pixels.clone()
    }
}

impl From<CorePatch> for Patch {
    fn from(inner: CorePatch) -> Patch {
        Patch { inner }
    }
}

/// Builds a core patch from JS values; `None` for an empty rectangle.
pub(super) fn core_patch(
    x: i32,
    y: i32,
    w: i32,
    h: i32,
    whole: bool,
    pixels: Vec<u8>,
) -> Option<CorePatch> {
    Rect::new(x, y, w, h).map(|rect| CorePatch {
        rect,
        pixels,
        whole,
    })
}
