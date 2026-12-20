//! Port of `RectSelectionToolTests.swift`.

#[macro_use]
mod support;
use support::*;

/// A red 20 × 20 square at (10, 10).
const SQUARE: (i32, i32, i32, i32) = (10, 10, 20, 20);

fn setup() -> PaintDriver {
    let mut paint = PaintDriver::default();
    paint.open(make_image(100, 100, WHITE, &[(SQUARE, RED)]));
    paint.select(ToolId::RectSelect);
    paint
}

fn moved(r: (i32, i32, i32, i32), d: i32) -> (i32, i32, i32, i32) {
    (r.0 + d, r.1 + d, r.2, r.3)
}

#[test]
fn drag_creates_selection() {
    let mut paint = setup();
    paint.stroke(&[(5.0, 5.0), (35.0, 35.0)]);

    assert!(paint.has_selection());
    assert_eq!(paint.selection_size(), Some((30.0, 30.0)));
    assert_eq!(paint.drawing_size(), Some((30.0, 30.0)));
}

#[test]
fn selecting_alone_does_not_change_image() {
    let mut paint = setup();
    paint.stroke(&[(5.0, 5.0), (35.0, 35.0)]);
    paint.commit();

    assert_eq!(paint.image().count_of(RED), 400);
    assert!(!paint.can_undo());
}

#[test]
fn move_selection() {
    let mut paint = setup();
    paint.stroke(&[(5.0, 5.0), (35.0, 35.0)]);

    paint.stroke(&[(20.0, 20.0), (70.0, 70.0)]); // drag from inside the selection
    paint.commit();

    assert_rect!(paint.image().bounds_of(RED), moved(SQUARE, 50), 0);
    assert_pixel!(
        paint.image(),
        20,
        20,
        WHITE,
        "the old place is filled with the secondary color"
    );
}

#[test]
fn move_leaves_secondary_color_behind() {
    let mut paint = setup();
    paint.set_secondary(BLUE);
    paint.stroke(&[(5.0, 5.0), (35.0, 35.0)]);

    paint.stroke(&[(20.0, 20.0), (70.0, 70.0)]);
    paint.commit();

    assert_eq!(
        paint.image().count_of(BLUE),
        30 * 30,
        "the vacated 30x30 area is blue"
    );
    assert_pixel!(paint.image(), 20, 20, BLUE);
    assert_pixel!(paint.image(), 65, 65, RED);
}

#[test]
fn moved_selection_is_previewed_before_commit() {
    let mut paint = setup();
    paint.stroke(&[(5.0, 5.0), (35.0, 35.0)]);
    paint.stroke(&[(20.0, 20.0), (70.0, 70.0)]);

    assert_pixel!(paint.preview(), 70, 70, RED);
    assert_pixel!(paint.image(), 70, 70, WHITE, "not committed yet");
}

#[test]
fn click_outside_commits_move() {
    let mut paint = setup();
    paint.stroke(&[(5.0, 5.0), (35.0, 35.0)]);
    paint.stroke(&[(20.0, 20.0), (70.0, 70.0)]);

    paint.click(5.0, 95.0);

    assert_pixel!(paint.image(), 70, 70, RED);
}

#[test]
fn opaque_selection_covers_what_is_below() {
    let mut paint = PaintDriver::default();
    paint.open(make_image(
        100,
        100,
        WHITE,
        &[(SQUARE, RED), ((55, 5, 30, 30), BLUE)],
    ));
    paint.select(ToolId::RectSelect);
    paint.stroke(&[(5.0, 5.0), (35.0, 35.0)]);

    paint.stroke(&[(20.0, 20.0), (70.0, 20.0)]); // right by 50, over the blue square
    paint.commit();

    assert_pixel!(paint.image(), 70, 20, RED);
    assert_pixel!(
        paint.image(),
        57,
        20,
        WHITE,
        "the selection's white margin covers the blue"
    );
}

#[test]
fn transparent_selection_keeps_what_is_below_its_background() {
    let mut paint = PaintDriver::default();
    paint.open(make_image(
        100,
        100,
        WHITE,
        &[(SQUARE, RED), ((55, 5, 30, 30), BLUE)],
    ));
    paint.set_transparent_selection(true);
    paint.select(ToolId::RectSelect);
    paint.stroke(&[(5.0, 5.0), (35.0, 35.0)]);

    paint.stroke(&[(20.0, 20.0), (70.0, 20.0)]);
    paint.commit();

    assert_pixel!(paint.image(), 70, 20, RED);
    assert_pixel!(
        paint.image(),
        57,
        20,
        BLUE,
        "white (secondary color) parts of the selection are transparent"
    );
}

#[test]
fn resize_selection_from_dialog() {
    let mut paint = setup();
    paint.stroke(&[(10.0, 10.0), (30.0, 30.0)]);

    paint.resize_dialog(40, 40, 0.0, 0.0);
    paint.commit();

    assert_eq!(
        paint.image_size(),
        (100, 100),
        "resizing a selection keeps the canvas size"
    );
    assert_rect!(paint.image().bounds_of(RED), (10, 10, 40, 40), 1);
}

#[test]
fn move_is_one_undo_step() {
    let mut paint = setup();
    paint.stroke(&[(5.0, 5.0), (35.0, 35.0)]);
    paint.stroke(&[(20.0, 20.0), (70.0, 70.0)]);
    paint.commit();

    paint.undo();

    assert_rect!(paint.image().bounds_of(RED), SQUARE, 0);
}

/// New here: dragging a corner grip scales the floating pixels.
#[test]
fn corner_grip_scales_selection() {
    let mut paint = setup();
    paint.stroke(&[(10.0, 10.0), (30.0, 30.0)]);

    // The bottom-right grip sits just outside the corner.
    paint.stroke(&[(33.0, 33.0), (53.0, 53.0)]);
    paint.commit();

    assert_rect!(paint.image().bounds_of(RED), (10, 10, 40, 40), 1);
}
