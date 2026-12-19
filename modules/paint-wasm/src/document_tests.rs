//! Unit tests for `document.rs`, a child module of it (private items are visible).

use super::*;

const RED: Rgba = Rgba([255, 0, 0, 255]);

fn p(x: f64, y: f64) -> Point {
    Point::new(x, y)
}

fn doc() -> Document {
    let mut d = Document::new(40, 30);
    d.set_thickness(4);
    d
}

/// A full dab stroke through the given points with the primary button.
fn stroke(d: &mut Document, points: &[(f64, f64)]) {
    let (first, rest) = points.split_first().unwrap();
    d.begin_stroke(p(first.0, first.1), Button::Primary);
    for &(x, y) in rest {
        d.add_point(p(x, y));
    }
    let last = points.last().unwrap();
    d.end_stroke(p(last.0, last.1));
}

#[test]
fn stroke_stays_in_preview_until_end() {
    let mut d = doc();
    d.begin_stroke(p(10.0, 10.0), Button::Primary);
    d.add_point(p(20.0, 10.0));
    assert_eq!(d.image().get(10, 10), Some(Rgba::WHITE));
    assert_eq!(d.preview().get(10, 10), Some(Rgba::BLACK));
    assert!(!d.can_undo());

    d.end_stroke(p(20.0, 10.0));
    assert_eq!(d.image().get(10, 10), Some(Rgba::BLACK));
    assert_eq!(d.image().get(20, 10), Some(Rgba::BLACK));
    assert_eq!(d.preview().get(10, 10), Some(Rgba::TRANSPARENT));
}

#[test]
fn cancel_leaves_image_and_history_untouched() {
    let mut d = doc();
    let blank = d.image().clone();
    d.begin_stroke(p(10.0, 10.0), Button::Primary);
    d.add_point(p(12.0, 12.0));
    d.cancel();
    assert_eq!(d.image(), &blank);
    assert_eq!(d.preview().get(10, 10), Some(Rgba::TRANSPARENT));
    assert!(!d.can_undo());
    // Points after a cancel are ignored until the next begin.
    d.add_point(p(30.0, 20.0));
    d.end_stroke(p(30.0, 20.0));
    assert_eq!(d.image(), &blank);
}

#[test]
fn one_stroke_is_one_undo_step() {
    let mut d = doc();
    let blank = d.image().clone();
    stroke(&mut d, &[(5.0, 5.0), (10.0, 5.0), (15.0, 5.0)]);
    let after_first = d.image().clone();
    stroke(&mut d, &[(5.0, 20.0), (15.0, 20.0)]);

    assert!(d.undo());
    assert_eq!(d.image(), &after_first);
    assert!(d.undo());
    assert_eq!(d.image(), &blank);
    assert!(!d.undo());
}

#[test]
fn redo_restores_and_new_commit_clears_redo() {
    let mut d = doc();
    stroke(&mut d, &[(5.0, 5.0)]);
    let painted = d.image().clone();
    d.undo();
    assert!(d.can_redo());
    assert!(d.redo());
    assert_eq!(d.image(), &painted);

    d.undo();
    stroke(&mut d, &[(30.0, 20.0)]);
    assert!(!d.can_redo());
    assert!(!d.redo());
}

#[test]
fn undo_during_gesture_cancels_it() {
    let mut d = doc();
    stroke(&mut d, &[(5.0, 5.0)]);
    d.begin_stroke(p(20.0, 20.0), Button::Primary);
    assert!(d.undo());
    assert_eq!(d.image().get(5, 5), Some(Rgba::WHITE));
    assert_eq!(d.preview().get(20, 20), Some(Rgba::TRANSPARENT));
    // The cancelled gesture does not commit on a late pointer-up.
    d.end_stroke(p(20.0, 20.0));
    assert_eq!(d.image().get(20, 20), Some(Rgba::WHITE));
}

#[test]
fn set_tool_mid_gesture_drops_it() {
    let mut d = doc();
    d.begin_stroke(p(10.0, 10.0), Button::Primary);
    d.set_tool(ToolId::Fill);
    assert_eq!(d.image().get(10, 10), Some(Rgba::WHITE));
    assert_eq!(d.tool_id(), ToolId::Fill);
    assert!(!d.can_undo());
}

#[test]
fn secondary_button_uses_secondary_color() {
    let mut d = doc();
    d.set_secondary(RED);
    d.begin_stroke(p(10.0, 10.0), Button::Secondary);
    d.end_stroke(p(10.0, 10.0));
    assert_eq!(d.image().get(10, 10), Some(RED));
}

#[test]
fn fill_is_one_step_and_same_color_adds_none() {
    let mut d = doc();
    stroke(&mut d, &[(20.0, 15.0)]);
    d.set_tool(ToolId::Fill);
    d.set_primary(RED);
    stroke(&mut d, &[(1.0, 1.0)]);
    assert_eq!(d.image().get(0, 0), Some(RED));
    assert_eq!(d.image().get(39, 29), Some(RED));
    assert_eq!(
        d.image().get(20, 15),
        Some(Rgba::BLACK),
        "the dab is a wall"
    );

    // Filling red on red changes nothing and records nothing.
    let before = d.version();
    stroke(&mut d, &[(1.0, 1.0)]);
    assert_eq!(d.version(), before);
    assert!(d.undo());
    assert_eq!(d.image().get(0, 0), Some(Rgba::WHITE));
}

#[test]
fn undo_step_stores_only_the_stroke_area() {
    let mut d = Document::with_history(1000, 1000, History::default());
    d.set_thickness(4);
    stroke(&mut d, &[(500.0, 500.0)]);
    assert_eq!(d.history.bytes(), 4 * 4 * 4);
}

#[test]
fn version_and_dirty_track_visible_changes() {
    let mut d = doc();
    assert_eq!(d.take_dirty(), None);
    let v0 = d.version();

    d.set_primary(RED);
    d.set_thickness(2);
    assert_eq!(d.version(), v0, "settings are not visible changes");

    d.begin_stroke(p(10.0, 10.0), Button::Primary);
    assert!(d.version() > v0);
    assert_eq!(d.take_dirty(), Rect::new(9, 9, 2, 2));
    assert_eq!(d.take_dirty(), None);

    let v1 = d.version();
    d.add_point(p(30.0, 20.0));
    assert!(d.version() > v1);
    assert_eq!(d.take_dirty(), Rect::new(29, 19, 2, 2));

    d.end_stroke(p(30.0, 20.0));
    // The commit touches the whole stroke: image and cleared preview.
    assert_eq!(d.take_dirty(), Rect::new(9, 9, 22, 12));

    let v2 = d.version();
    d.undo();
    assert!(d.version() > v2);
    assert_eq!(d.take_dirty(), Rect::new(9, 9, 22, 12));

    let v3 = d.version();
    assert!(d.redo());
    assert!(d.version() > v3);
    d.take_dirty();
    let v4 = d.version();
    d.end_stroke(p(1.0, 1.0)); // no gesture: nothing happens
    assert_eq!(d.version(), v4);
    assert_eq!(d.take_dirty(), None);
}
