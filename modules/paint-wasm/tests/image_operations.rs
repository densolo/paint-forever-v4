//! Port of `ImageOperationTests.swift`: select all, delete, crop, paste,
//! rotate and flip.

#[macro_use]
mod support;
use support::*;

// --- Select all and delete ---------------------------------------------------

#[test]
fn select_all_then_delete_clears_to_secondary_color() {
    let mut paint = PaintDriver::default();
    paint.open(make_image(100, 100, WHITE, &[((10, 10, 20, 20), RED)]));
    paint.set_secondary(BLUE);

    paint.select_all();
    paint.delete_selection();

    assert_eq!(paint.image().count_of(BLUE), 100 * 100);
}

#[test]
fn delete_part_of_image() {
    let mut paint = PaintDriver::default();
    paint.open(make_image(100, 100, RED, &[]));
    paint.select(ToolId::RectSelect);
    paint.stroke(&[(10.0, 10.0), (40.0, 40.0)]);

    paint.delete_selection();

    assert_rect!(paint.image().bounds_of(WHITE), (10, 10, 30, 30), 0);
}

#[test]
fn delete_is_one_undo_step() {
    let mut paint = PaintDriver::default();
    paint.open(make_image(100, 100, RED, &[]));
    paint.select_all();
    paint.delete_selection();

    paint.undo();

    assert_eq!(paint.image().count_of(RED), 100 * 100);
}

// --- Crop ----------------------------------------------------------------------------

#[test]
fn crop_to_selection() {
    let mut paint = PaintDriver::default();
    paint.open(make_image(100, 100, WHITE, &[((10, 10, 20, 20), RED)]));
    paint.select(ToolId::RectSelect);
    paint.stroke(&[(5.0, 5.0), (35.0, 45.0)]);

    paint.crop();

    assert_eq!(paint.image_size(), (30, 40));
    assert_rect!(paint.image().bounds_of(RED), (5, 5, 20, 20), 0);
}

#[test]
fn crop_is_one_undo_step() {
    let mut paint = PaintDriver::default();
    paint.select(ToolId::RectSelect);
    paint.stroke(&[(5.0, 5.0), (35.0, 45.0)]);
    paint.crop();

    paint.undo();

    assert_eq!(paint.image_size(), (100, 100));
}

// --- Paste ----------------------------------------------------------------------------

#[test]
fn paste_places_image_at_top_left_as_selection() {
    let mut paint = PaintDriver::default();
    paint.paste_image(make_image(20, 10, RED, &[]));

    assert_pixel!(paint.preview(), 5, 5, RED);
    assert_blank!(paint.image(), "pasted image floats until committed");

    paint.commit();
    assert_rect!(paint.image().bounds_of(RED), (0, 0, 20, 10), 0);
}

#[test]
fn pasted_image_can_be_moved() {
    let mut paint = PaintDriver::default();
    paint.paste_image(make_image(30, 30, RED, &[]));

    paint.stroke(&[(15.0, 15.0), (65.0, 65.0)]);
    paint.commit();

    assert_rect!(paint.image().bounds_of(RED), (50, 50, 30, 30), 0);
    assert_pixel!(
        paint.image(),
        5,
        5,
        WHITE,
        "pasting doesn't cut what was under it"
    );
}

// --- Rotate and flip --------------------------------------------------------------------

/// 100 × 60 with a red marker in the top-left corner and a blue one in the
/// top-right.
fn marked() -> PaintDriver {
    let mut paint = PaintDriver::default();
    paint.open(make_image(
        100,
        60,
        WHITE,
        &[((0, 0, 10, 10), RED), ((90, 0, 10, 10), BLUE)],
    ));
    paint
}

#[test]
fn rotate_right() {
    let mut paint = marked();
    paint.rotate_right();
    assert_eq!(paint.image_size(), (60, 100));
    assert_rect!(paint.image().bounds_of(RED), (50, 0, 10, 10), 0);
    assert_rect!(paint.image().bounds_of(BLUE), (50, 90, 10, 10), 0);
}

#[test]
fn rotate_left() {
    let mut paint = marked();
    paint.rotate_left();
    assert_eq!(paint.image_size(), (60, 100));
    assert_rect!(paint.image().bounds_of(RED), (0, 90, 10, 10), 0);
    assert_rect!(paint.image().bounds_of(BLUE), (0, 0, 10, 10), 0);
}

#[test]
fn rotate_180() {
    let mut paint = marked();
    paint.rotate_180();
    assert_eq!(paint.image_size(), (100, 60));
    assert_rect!(paint.image().bounds_of(RED), (90, 50, 10, 10), 0);
}

#[test]
fn flip_horizontal() {
    let mut paint = marked();
    paint.flip_horizontal();
    assert_rect!(paint.image().bounds_of(RED), (90, 0, 10, 10), 0);
    assert_rect!(paint.image().bounds_of(BLUE), (0, 0, 10, 10), 0);
}

#[test]
fn flip_vertical() {
    let mut paint = marked();
    paint.flip_vertical();
    assert_rect!(paint.image().bounds_of(RED), (0, 50, 10, 10), 0);
}

#[test]
fn rotate_can_be_undone() {
    let mut paint = marked();
    paint.rotate_right();
    paint.undo();
    assert_eq!(paint.image_size(), (100, 60));
}

/// New here: with a selection, Rotate turns only the selection (as in MS
/// Paint).
#[test]
fn rotate_with_selection_turns_only_the_selection() {
    let mut paint = PaintDriver::default();
    paint.open(make_image(100, 100, WHITE, &[((10, 10, 20, 10), RED)]));
    paint.select(ToolId::RectSelect);
    paint.stroke(&[(10.0, 10.0), (30.0, 20.0)]);

    paint.rotate_right();
    paint.commit();

    assert_eq!(paint.image_size(), (100, 100));
    assert_rect!(paint.image().bounds_of(RED), (10, 10, 10, 20), 0);
}
