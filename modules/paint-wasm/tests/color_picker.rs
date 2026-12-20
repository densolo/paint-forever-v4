//! Port of `ColorPickerToolTests.swift`.

#[macro_use]
mod support;
use support::*;

/// Full-height columns: red on the left, blue on the right.
fn columns() -> PaintDriver {
    let mut paint = PaintDriver::default();
    paint.open(make_image(
        100,
        100,
        WHITE,
        &[((0, 0, 30, 100), RED), ((70, 0, 30, 100), BLUE)],
    ));
    paint
}

#[test]
fn picks_into_primary_color() {
    let mut paint = columns();
    paint.select(ToolId::Picker);

    paint.click(10.0, 50.0);

    assert!(
        is_close(paint.primary(), RED, 12),
        "primary is {:?}",
        paint.primary()
    );
}

#[test]
fn picks_into_secondary_color_when_selected() {
    let mut paint = columns();
    paint.color_slot = 2;
    paint.select(ToolId::Picker);

    paint.click(90.0, 50.0);

    assert!(
        is_close(paint.secondary(), BLUE, 12),
        "secondary is {:?}",
        paint.secondary()
    );
    assert!(is_close(paint.primary(), BLACK, 12), "primary stays");
}

#[test]
fn picks_pixel_under_cursor_vertically() {
    let mut paint = PaintDriver::default();
    // Red top band, blue bottom band.
    paint.open(make_image(
        100,
        100,
        WHITE,
        &[((0, 0, 100, 20), RED), ((0, 80, 100, 20), BLUE)],
    ));
    paint.select(ToolId::Picker);

    paint.click(50.0, 10.0);

    assert!(
        is_close(paint.primary(), RED, 12),
        "primary is {:?}",
        paint.primary()
    );
}

#[test]
fn right_click_picks_into_secondary_color() {
    let mut paint = columns();
    paint.select(ToolId::Picker);

    paint.right_click(90.0, 50.0);

    assert!(is_close(paint.secondary(), BLUE, 12));
}

#[test]
fn does_not_change_image() {
    let mut paint = columns();
    paint.select(ToolId::Picker);

    paint.click(10.0, 50.0);

    assert_eq!(paint.image().count_of(RED), 30 * 100);
    assert!(!paint.can_undo());
}
