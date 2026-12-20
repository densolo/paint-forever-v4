//! Port of `EraserToolTests.swift`.

#[macro_use]
mod support;
use support::*;

#[test]
fn erases_with_secondary_color() {
    let mut paint = PaintDriver::default();
    paint.open(make_image(100, 100, WHITE, &[((0, 40, 100, 20), BLACK)]));
    paint.set_eraser_thickness(10);
    paint.select(ToolId::Eraser);

    paint.stroke(&[(50.0, 20.0), (50.0, 80.0)]);

    assert_pixel!(paint.image(), 50, 50, WHITE, "erased across the black band");
    assert_pixel!(paint.image(), 20, 50, BLACK, "the rest of the band stays");
}

#[test]
fn paints_secondary_color_on_blank_area() {
    let mut paint = PaintDriver::default();
    paint.set_secondary(BLUE);
    paint.set_eraser_thickness(8);
    paint.select(ToolId::Eraser);

    paint.stroke(&[(10.0, 50.0), (90.0, 50.0)]);

    assert_pixel!(paint.image(), 50, 50, BLUE);
    assert_rect!(paint.image().painted_bounds(), (6, 46, 88, 8));
}

#[test]
fn single_click_erases_square() {
    let mut paint = PaintDriver::default();
    paint.open(make_image(100, 100, BLACK, &[]));
    paint.set_eraser_thickness(10);
    paint.select(ToolId::Eraser);

    paint.click(50.0, 50.0);

    assert_rect!(paint.image().bounds_of(WHITE), (45, 45, 10, 10), 1);
}

#[test]
fn each_stroke_is_one_undo_step() {
    let mut paint = PaintDriver::default();
    paint.open(make_image(100, 100, BLACK, &[]));
    paint.set_eraser_thickness(10);
    paint.select(ToolId::Eraser);
    paint.stroke(&[(10.0, 20.0), (90.0, 20.0)]);
    paint.stroke(&[(10.0, 80.0), (90.0, 80.0)]);

    paint.undo();

    assert_pixel!(paint.image(), 50, 20, WHITE);
    assert_pixel!(paint.image(), 50, 80, BLACK);
}
