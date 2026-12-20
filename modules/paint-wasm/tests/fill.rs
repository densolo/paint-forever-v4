//! Port of `FillToolTests.swift`.

#[macro_use]
mod support;
use support::*;

#[test]
fn fills_blank_image() {
    let mut paint = PaintDriver::default();
    paint.set_primary(RED);
    paint.select(ToolId::Fill);

    paint.click(50.0, 50.0);

    assert_eq!(paint.image().count_of(RED), 100 * 100);
}

#[test]
fn fill_stops_at_boundary() {
    let mut paint = PaintDriver::default();
    // A black frame from (20, 20) to (80, 80), 2 px wide.
    paint.open(make_image(
        100,
        100,
        WHITE,
        &[
            ((20, 20, 60, 2), BLACK),
            ((20, 78, 60, 2), BLACK),
            ((20, 20, 2, 60), BLACK),
            ((78, 20, 2, 60), BLACK),
        ],
    ));
    paint.set_primary(RED);
    paint.select(ToolId::Fill);

    paint.click(50.0, 50.0);

    assert_pixel!(paint.image(), 50, 50, RED);
    assert_pixel!(paint.image(), 23, 23, RED, "fills right up to the frame");
    assert_pixel!(paint.image(), 20, 50, BLACK, "the frame stays");
    assert_pixel!(paint.image(), 10, 10, WHITE, "outside stays");
    assert_rect!(paint.image().bounds_of(RED), (22, 22, 56, 56), 0);
}

#[test]
fn fills_only_matching_color() {
    let mut paint = PaintDriver::default();
    paint.open(make_image(100, 100, WHITE, &[((0, 0, 50, 100), GREEN)]));
    paint.set_primary(RED);
    paint.select(ToolId::Fill);

    paint.click(25.0, 50.0);

    assert_eq!(
        paint.image().count_of(RED),
        50 * 100,
        "replaces the green half"
    );
    assert_eq!(
        paint.image().count_of(WHITE),
        50 * 100,
        "keeps the white half"
    );
}

#[test]
fn fill_red_over_blue() {
    let mut paint = PaintDriver::default();
    paint.open(make_image(100, 100, BLUE, &[]));
    paint.set_primary(RED);
    paint.select(ToolId::Fill);

    paint.click(50.0, 50.0);

    assert_eq!(paint.image().count_of(RED), 100 * 100);
}

#[test]
fn click_targets_top_left_coordinates() {
    let mut paint = PaintDriver::default();
    // Green top half, white bottom half.
    paint.open(make_image(100, 100, WHITE, &[((0, 0, 100, 50), GREEN)]));
    paint.set_primary(RED);
    paint.select(ToolId::Fill);

    paint.click(50.0, 10.0);

    assert_pixel!(paint.image(), 50, 10, RED);
    assert_pixel!(paint.image(), 50, 90, WHITE);
}

#[test]
fn each_fill_is_one_undo_step() {
    let mut paint = PaintDriver::default();
    paint.set_primary(RED);
    paint.select(ToolId::Fill);
    paint.click(50.0, 50.0);

    paint.undo();

    assert_blank!(paint.image());
}

/// New here: the right button fills with the secondary color.
#[test]
fn right_click_fills_with_secondary_color() {
    let mut paint = PaintDriver::default();
    paint.set_secondary(GREEN);
    paint.select(ToolId::Fill);

    paint.right_click(50.0, 50.0);

    assert_eq!(paint.image().count_of(GREEN), 100 * 100);
}
