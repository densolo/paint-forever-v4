//! Port of `PencilToolTests.swift`.

#[macro_use]
mod support;
use support::*;

#[test]
fn stroke_draws_in_primary_color() {
    let mut paint = PaintDriver::default();
    paint.set_primary(RED);
    paint.set_line_thickness(3);
    paint.select(ToolId::Pencil);

    paint.stroke(&[(10.0, 20.0), (60.0, 20.0)]);

    assert_pixel!(paint.image(), 35, 20, RED);
    assert_rect!(paint.image().painted_bounds(), (10, 20, 50, 1));
}

#[test]
fn stroke_commits_on_mouse_up() {
    let mut paint = PaintDriver::default();
    paint.select(ToolId::Pencil);

    paint.stroke(&[(10.0, 10.0), (10.0, 50.0)]);

    assert!(paint.image().painted_bounds().is_some());
    assert!(paint.can_undo());
}

#[test]
fn thickness_controls_width() {
    let mut paint = PaintDriver::default();
    paint.set_line_thickness(8);
    paint.select(ToolId::Pencil);

    paint.stroke(&[(20.0, 50.0), (80.0, 50.0)]);

    let bounds = paint.image().painted_bounds().unwrap();
    assert!((bounds.h - 8).abs() <= 2, "height {}", bounds.h);
}

#[test]
fn follows_polyline() {
    let mut paint = PaintDriver::default();
    paint.set_line_thickness(3);
    paint.select(ToolId::Pencil);

    paint.stroke(&[(10.0, 10.0), (90.0, 10.0), (90.0, 90.0)]);

    assert_pixel!(paint.image(), 50, 10, BLACK);
    assert_pixel!(paint.image(), 90, 50, BLACK);
    assert_pixel!(
        paint.image(),
        50,
        50,
        WHITE,
        "the stroke must not close the shape"
    );
}

#[test]
fn each_stroke_is_one_undo_step() {
    let mut paint = PaintDriver::default();
    paint.set_line_thickness(3);
    paint.select(ToolId::Pencil);
    paint.stroke(&[(10.0, 20.0), (90.0, 20.0)]);
    paint.stroke(&[(10.0, 80.0), (90.0, 80.0)]);

    paint.undo();

    assert_pixel!(paint.image(), 50, 20, BLACK, "first stroke stays");
    assert_pixel!(paint.image(), 50, 80, WHITE, "second stroke is undone");

    paint.undo();
    assert_blank!(paint.image());
}

#[test]
fn redo_restores_undone_stroke() {
    let mut paint = PaintDriver::default();
    paint.set_line_thickness(3);
    paint.select(ToolId::Pencil);
    paint.stroke(&[(10.0, 20.0), (90.0, 20.0)]);
    paint.undo();

    assert!(paint.can_redo());
    paint.redo();
    assert_pixel!(paint.image(), 50, 20, BLACK);
    assert!(!paint.can_redo());

    paint.undo();
    assert_blank!(paint.image(), "a redone step can be undone again");
}

/// New here: the right button draws in the secondary color, as in MS Paint
/// (the Swift pencil ignored the right button).
#[test]
fn right_button_draws_in_secondary_color() {
    let mut paint = PaintDriver::default();
    paint.set_secondary(BLUE);
    paint.set_line_thickness(3);
    paint.select(ToolId::Pencil);

    paint.right_press(10.0, 20.0);
    paint.drag(60.0, 20.0);
    paint.release(60.0, 20.0);

    assert_pixel!(paint.image(), 35, 20, BLUE);
}

/// New here: a fast stroke (two far-apart events) has no gaps.
#[test]
fn fast_stroke_has_no_gaps() {
    let mut paint = PaintDriver::default();
    paint.select(ToolId::Pencil);

    paint.stroke_through_clicks(&[(5.0, 5.0), (95.0, 60.0)]);

    for x in 5..=95 {
        let column = paint
            .image()
            .count_where(Some(Rect::new(x, 0, 1, 100).unwrap()), |c| c == BLACK);
        assert!(column >= 1, "column {x} is empty");
    }
}

/// The 1 px dab bug of the old placeholder tool: a 1 px dot at whole
/// coordinates painted nothing.
#[test]
fn one_pixel_click_paints_one_pixel() {
    let mut paint = PaintDriver::default();
    paint.select(ToolId::Pencil);

    paint.click(10.0, 20.0);

    assert_eq!(paint.image().count_of(BLACK), 1);
    assert_pixel!(paint.image(), 10, 20, BLACK);
}
