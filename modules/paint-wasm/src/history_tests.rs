//! Unit tests for `history.rs`, a child module of it (private items are visible).

use super::*;
use crate::color::Rgba;

fn rect(x: i32, y: i32, w: i32, h: i32) -> Rect {
    Rect::new(x, y, w, h).unwrap()
}

/// Paints `rect` black on `image` and records it, like a commit does.
fn paint(history: &mut History, image: &mut Bitmap, r: Rect) {
    history.push(r, image.copy_rect(r));
    image.fill_rect(r, Rgba::BLACK);
}

#[test]
fn undo_and_redo_restore_exact_pixels() {
    let mut image = Bitmap::new(8, 8, Rgba::WHITE);
    let mut history = History::default();
    let blank = image.clone();
    paint(&mut history, &mut image, rect(1, 1, 3, 2));
    let painted = image.clone();

    assert_eq!(history.undo(&mut image), Some(rect(1, 1, 3, 2)));
    assert_eq!(image, blank);
    assert_eq!(history.redo(&mut image), Some(rect(1, 1, 3, 2)));
    assert_eq!(image, painted);
}

#[test]
fn step_stores_only_the_changed_rect() {
    let mut image = Bitmap::new(100, 100, Rgba::WHITE);
    let mut history = History::default();
    paint(&mut history, &mut image, rect(10, 10, 4, 5));
    assert_eq!(history.bytes(), 4 * 5 * 4);
}

#[test]
fn new_step_clears_redo() {
    let mut image = Bitmap::new(8, 8, Rgba::WHITE);
    let mut history = History::default();
    paint(&mut history, &mut image, rect(0, 0, 2, 2));
    history.undo(&mut image);
    assert!(history.can_redo());
    paint(&mut history, &mut image, rect(4, 4, 2, 2));
    assert!(!history.can_redo());
    assert_eq!(history.bytes(), 2 * 2 * 4);
}

#[test]
fn budget_drops_oldest_and_keeps_newest() {
    let mut image = Bitmap::new(20, 20, Rgba::WHITE);
    // Room for two 4x4 steps (64 bytes each).
    let mut history = History::with_budget(128);
    paint(&mut history, &mut image, rect(0, 0, 4, 4));
    paint(&mut history, &mut image, rect(5, 5, 4, 4));
    paint(&mut history, &mut image, rect(10, 10, 4, 4));
    assert_eq!(history.undo_len(), 2);
    assert_eq!(history.bytes(), 128);

    // A single step over budget is still kept.
    paint(&mut history, &mut image, rect(0, 0, 10, 10));
    assert_eq!(history.undo_len(), 1);

    // The first step was dropped: undoing everything leaves it painted.
    while history.undo(&mut image).is_some() {}
    assert_eq!(image.get(0, 0), Some(Rgba::BLACK));
}
