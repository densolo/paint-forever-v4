//! Port of `LineToolTests.swift`.

#[macro_use]
mod support;
use support::*;

#[test]
fn line_is_previewed_until_another_tool_is_selected() {
    let mut paint = PaintDriver::default();
    paint.set_line_thickness(3);
    paint.select(ToolId::Line);

    paint.stroke(&[(10.0, 50.0), (90.0, 50.0)]);

    assert_pixel!(paint.preview(), 50, 50, BLACK, "the canvas shows the line");
    assert_blank!(paint.image(), "the line isn't committed yet");

    paint.commit();

    assert_pixel!(paint.image(), 50, 50, BLACK);
    assert_rect!(paint.image().painted_bounds(), (10, 49, 80, 3));
}

#[test]
fn draws_straight_line_between_endpoints_only() {
    let mut paint = PaintDriver::default();
    paint.set_line_thickness(3);
    paint.select(ToolId::Line);

    // A wavy drag still produces one straight segment from start to end.
    paint.stroke(&[(10.0, 10.0), (50.0, 80.0), (90.0, 90.0)]);
    paint.commit();

    assert_pixel!(
        paint.image(),
        50,
        50,
        BLACK,
        "midpoint of the straight segment"
    );
    assert_pixel!(
        paint.image(),
        50,
        80,
        WHITE,
        "the line ignores intermediate mouse positions"
    );
}

#[test]
fn uses_primary_color_and_thickness() {
    let mut paint = PaintDriver::default();
    paint.set_primary(BLUE);
    paint.set_line_thickness(6);
    paint.select(ToolId::Line);

    paint.stroke(&[(20.0, 30.0), (80.0, 30.0)]);
    paint.commit();

    assert_pixel!(paint.image(), 50, 30, BLUE);
    let h = paint.image().painted_bounds().unwrap().h;
    assert!((h - 6).abs() <= 1, "height {h}");
}

#[test]
fn reports_size_while_dragging() {
    let mut paint = PaintDriver::default();
    paint.select(ToolId::Line);

    paint.press(10.0, 10.0);
    paint.drag(40.0, 30.0);

    assert_eq!(paint.drawing_size(), Some((30.0, 20.0)));
    paint.release(40.0, 30.0);
}

#[test]
fn starting_second_line_keeps_the_first() {
    let mut paint = PaintDriver::default();
    paint.set_line_thickness(3);
    paint.select(ToolId::Line);
    paint.stroke(&[(10.0, 20.0), (90.0, 20.0)]);

    paint.stroke(&[(10.0, 80.0), (90.0, 80.0)]);
    paint.commit();

    assert_pixel!(paint.image(), 50, 80, BLACK);
    assert_pixel!(paint.image(), 50, 20, BLACK);

    paint.undo();
    assert_pixel!(
        paint.image(),
        50,
        80,
        WHITE,
        "each line is its own undo step"
    );
    assert_pixel!(paint.image(), 50, 20, BLACK);
}
