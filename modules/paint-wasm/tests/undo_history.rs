//! Port of `UndoHistoryTests.swift`. The Swift app kept 10 full images and
//! dropped the whole history on the eleventh step; here the history keeps
//! the newest steps within a memory budget (tested in `history.test.ts`),
//! so only the core's side is tested here.

#[macro_use]
mod support;
use support::*;

/// Draws `count` separate pencil strokes, one per row.
fn draw_strokes(paint: &mut PaintDriver, count: usize) {
    paint.set_line_thickness(2);
    paint.select(ToolId::Pencil);
    for i in 0..count {
        let y = 5.0 + i as f64 * 8.0;
        paint.stroke(&[(10.0, y), (90.0, y)]);
    }
}

#[test]
fn new_document_has_nothing_to_undo() {
    let paint = PaintDriver::default();
    assert!(!paint.can_undo());
    assert!(!paint.can_redo());
}

#[test]
fn undoes_ten_steps() {
    let mut paint = PaintDriver::default();
    draw_strokes(&mut paint, 10);
    for _ in 0..10 {
        paint.undo();
    }
    assert_blank!(paint.image());
    assert!(!paint.can_undo());
}

/// Replaces Swift's `testHistoryIsClearedPastTenSteps` (a known flaw): an
/// eleventh step keeps the history.
#[test]
fn history_keeps_steps_past_ten() {
    let mut paint = PaintDriver::default();
    draw_strokes(&mut paint, 11);
    for _ in 0..11 {
        assert!(paint.can_undo());
        paint.undo();
    }
    assert_blank!(paint.image());
}

#[test]
fn new_action_after_undo_clears_redo() {
    let mut paint = PaintDriver::default();
    draw_strokes(&mut paint, 2);
    paint.undo();
    draw_strokes(&mut paint, 1);
    assert!(!paint.can_redo());
}
