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

// Grips on an editable line, as in MS Paint (beyond the Swift app; plan
// `_docs/plans/2026-12-21-line-grips.md`).

#[test]
fn an_editable_line_shows_a_grip_at_each_end() {
    let mut paint = PaintDriver::default();
    paint.select(ToolId::Line);

    paint.press(10.0, 20.0);
    paint.drag(90.0, 20.0);
    assert!(paint.handles().is_empty(), "no grips while drawing");

    paint.release(90.0, 20.0);
    assert_eq!(paint.handles(), vec![(10.0, 20.0), (90.0, 20.0)]);

    paint.commit();
    assert!(paint.handles().is_empty(), "no grips once committed");
}

#[test]
fn dragging_an_end_grip_moves_that_end() {
    let mut paint = PaintDriver::default();
    paint.set_line_thickness(3);
    paint.select(ToolId::Line);
    paint.stroke(&[(10.0, 20.0), (90.0, 20.0)]);

    paint.stroke(&[(90.0, 20.0), (90.0, 80.0)]);
    assert_blank!(paint.image(), "adjusting the line commits nothing");
    assert_eq!(paint.handles(), vec![(10.0, 20.0), (90.0, 80.0)]);

    paint.commit();
    assert_pixel!(paint.image(), 50, 50, BLACK, "the middle of the new line");
    assert_pixel!(paint.image(), 80, 20, WHITE, "the old end is gone");
}

#[test]
fn dragging_the_start_grip_moves_the_start() {
    let mut paint = PaintDriver::default();
    paint.set_line_thickness(3);
    paint.select(ToolId::Line);
    paint.stroke(&[(10.0, 20.0), (90.0, 20.0)]);

    paint.stroke(&[(11.0, 21.0), (10.0, 80.0)]);
    assert_eq!(paint.handles(), vec![(10.0, 80.0), (90.0, 20.0)]);
}

#[test]
fn dragging_the_line_moves_it_whole() {
    let mut paint = PaintDriver::default();
    paint.set_line_thickness(3);
    paint.select(ToolId::Line);
    paint.stroke(&[(10.0, 20.0), (90.0, 20.0)]);

    // Grab the middle, one pixel off the line's center.
    paint.stroke(&[(50.0, 21.0), (50.0, 71.0)]);
    assert_eq!(paint.handles(), vec![(10.0, 70.0), (90.0, 70.0)]);

    paint.commit();
    assert_pixel!(paint.image(), 50, 70, BLACK);
    assert_pixel!(paint.image(), 50, 20, WHITE, "nothing left where it was");
    assert_rect!(paint.image().painted_bounds(), (10, 69, 80, 3));
}

#[test]
fn shift_snaps_a_dragged_end_to_45_degrees() {
    let mut paint = PaintDriver::default();
    paint.select(ToolId::Line);
    paint.stroke(&[(10.0, 90.0), (90.0, 90.0)]);

    // Up and to the right, a little off 45°.
    paint.set_shift(true);
    paint.stroke(&[(90.0, 90.0), (75.0, 30.0)]);
    paint.set_shift(false);

    let ends = paint.handles();
    let (x, y) = ends[1];
    assert!(x > 10.0, "{ends:?}");
    assert_eq!(
        x - 10.0,
        90.0 - y,
        "the end lies on the 45° line through the start: {ends:?}"
    );
}

#[test]
fn a_press_away_from_the_line_commits_it_and_starts_a_new_one() {
    let mut paint = PaintDriver::default();
    paint.set_line_thickness(3);
    paint.select(ToolId::Line);
    paint.stroke(&[(10.0, 20.0), (90.0, 20.0)]);

    paint.stroke(&[(10.0, 60.0), (90.0, 60.0)]);

    assert_pixel!(paint.image(), 50, 20, BLACK, "the first line is committed");
    assert_eq!(paint.handles(), vec![(10.0, 60.0), (90.0, 60.0)]);
}

#[test]
fn a_line_with_its_adjustments_is_one_undo_step() {
    let mut paint = PaintDriver::default();
    paint.set_line_thickness(3);
    paint.select(ToolId::Line);
    paint.stroke(&[(10.0, 20.0), (90.0, 20.0)]);
    paint.stroke(&[(90.0, 20.0), (90.0, 80.0)]);
    paint.stroke(&[(50.0, 51.0), (40.0, 51.0)]);
    paint.commit();
    assert!(paint.image().painted_bounds().is_some());

    paint.undo();
    assert_blank!(
        paint.image(),
        "one undo removes the line and its adjustments"
    );
}

#[test]
fn a_click_makes_no_grips() {
    let mut paint = PaintDriver::default();
    paint.select(ToolId::Line);
    paint.click(50.0, 50.0);
    assert!(paint.handles().is_empty());
}
