//! Undo/redo that stores only the changed region of each step.
//!
//! A step holds a rectangle and the pixels it held on the other side of the
//! change. Undo and redo both swap those pixels with the image, so after a
//! swap the step holds the pixels needed to go back again: one buffer per
//! step serves both directions.

use std::collections::VecDeque;

use crate::bitmap::Bitmap;
use crate::geom::Rect;

/// Default memory budget for the stored pixels of all steps.
pub const DEFAULT_BUDGET_BYTES: usize = 128 * 1024 * 1024;

#[derive(Debug)]
struct Step {
    rect: Rect,
    pixels: Vec<u8>,
}

impl Step {
    fn bytes(&self) -> usize {
        self.pixels.len()
    }

    /// Swaps the stored pixels with the image and returns the changed rect.
    fn swap(&mut self, image: &mut Bitmap) -> Rect {
        image.swap_rect(self.rect, &mut self.pixels);
        self.rect
    }
}

#[derive(Debug)]
pub struct History {
    undo: VecDeque<Step>,
    redo: Vec<Step>,
    bytes: usize,
    budget: usize,
}

impl Default for History {
    fn default() -> Self {
        History::with_budget(DEFAULT_BUDGET_BYTES)
    }
}

impl History {
    pub fn with_budget(budget: usize) -> History {
        History {
            undo: VecDeque::new(),
            redo: Vec::new(),
            bytes: 0,
            budget,
        }
    }

    /// Records a change: `before` holds the pixels `rect` had before it
    /// (as produced by `Bitmap::copy_rect`). Clears the redo stack, then
    /// drops the oldest steps while over budget, always keeping the newest.
    pub fn push(&mut self, rect: Rect, before: Vec<u8>) {
        debug_assert_eq!(before.len(), rect.area() * 4);
        for step in self.redo.drain(..) {
            self.bytes -= step.bytes();
        }
        let step = Step {
            rect,
            pixels: before,
        };
        self.bytes += step.bytes();
        self.undo.push_back(step);
        while self.bytes > self.budget && self.undo.len() > 1 {
            let dropped = self.undo.pop_front().unwrap();
            self.bytes -= dropped.bytes();
        }
    }

    /// Undoes the newest step on `image`. Returns the changed rect.
    pub fn undo(&mut self, image: &mut Bitmap) -> Option<Rect> {
        let mut step = self.undo.pop_back()?;
        let rect = step.swap(image);
        self.redo.push(step);
        Some(rect)
    }

    /// Redoes the last undone step on `image`. Returns the changed rect.
    pub fn redo(&mut self, image: &mut Bitmap) -> Option<Rect> {
        let mut step = self.redo.pop()?;
        let rect = step.swap(image);
        self.undo.push_back(step);
        Some(rect)
    }

    pub fn can_undo(&self) -> bool {
        !self.undo.is_empty()
    }

    pub fn can_redo(&self) -> bool {
        !self.redo.is_empty()
    }

    pub fn undo_len(&self) -> usize {
        self.undo.len()
    }

    /// Bytes of pixel data held by all steps, undo and redo.
    pub fn bytes(&self) -> usize {
        self.bytes
    }
}

#[cfg(test)]
#[path = "history_tests.rs"]
mod tests;
