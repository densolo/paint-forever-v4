//! Shapes: drawing, editing in the frame, outline and fill, Shift, rotate,
//! and one undo step per shape. MS Paint is the reference (the Swift app
//! had no shapes).

#[macro_use]
mod support;
use support::*;

fn drag(paint: &mut PaintDriver, from: (f64, f64), to: (f64, f64)) {
    paint.press(from.0, from.1);
    paint.drag(to.0, to.1);
    paint.release(to.0, to.1);
}

#[test]
fn a_shape_is_previewed_until_committed_then_is_one_undo_step() {
    let mut paint = PaintDriver::default();
    paint.select_shape(ShapeKind::Rectangle);
    drag(&mut paint, (10.0, 10.0), (50.0, 30.0));

    assert_pixel!(paint.preview(), 10, 10, BLACK);
    assert_blank!(paint.image(), "the shape is still editable");
    assert_eq!(paint.frame(), Some(RectF::new(10.0, 10.0, 41.0, 21.0)));

    paint.commit();
    assert_rect!(paint.image().painted_bounds(), (10, 10, 41, 21), 0);
    assert_pixel!(paint.image(), 30, 20, WHITE, "no fill by default");

    paint.undo();
    assert_blank!(paint.image());
}

#[test]
fn a_press_outside_commits_and_starts_the_next_shape() {
    let mut paint = PaintDriver::default();
    paint.select_shape(ShapeKind::Oval);
    drag(&mut paint, (10.0, 10.0), (40.0, 40.0));
    drag(&mut paint, (60.0, 60.0), (90.0, 90.0));

    assert!(
        paint.image().count_of(BLACK) > 50,
        "the first oval is committed"
    );
    assert_pixel!(paint.image(), 75, 60, WHITE, "the second one is not");
    assert_pixel!(paint.preview(), 75, 60, BLACK);
    paint.commit();
    paint.undo();
    paint.undo();
    assert_blank!(paint.image(), "two shapes, two steps");
}

#[test]
fn moving_and_resizing_redraw_the_shape_crisply() {
    let mut paint = PaintDriver::default();
    paint.select_shape(ShapeKind::Rectangle);
    drag(&mut paint, (10.0, 10.0), (29.0, 29.0));

    // Move by the body.
    drag(&mut paint, (20.0, 20.0), (40.0, 30.0));
    assert_eq!(paint.frame(), Some(RectF::new(30.0, 20.0, 20.0, 20.0)));
    // Resize by the bottom-right grip (3 px outside the corner).
    drag(&mut paint, (53.0, 43.0), (73.0, 63.0));
    assert_eq!(paint.frame(), Some(RectF::new(30.0, 20.0, 40.0, 40.0)));

    paint.commit();
    assert_rect!(paint.image().painted_bounds(), (30, 20, 40, 40), 0);
    // Still a 1 px outline: redrawn, not scaled.
    assert_pixel!(paint.image(), 31, 40, WHITE);
    assert_eq!(paint.image().count_of(BLACK), 4 * 39);
}

#[test]
fn outline_and_fill_follow_the_menus_while_editable() {
    let mut paint = PaintDriver::default();
    paint.set_secondary(BLUE);
    paint.select_shape(ShapeKind::Rectangle);
    drag(&mut paint, (10.0, 10.0), (50.0, 50.0));

    paint.set_fill(true);
    assert_pixel!(paint.preview(), 30, 30, BLUE, "filled with Color 2");
    assert_pixel!(paint.preview(), 10, 30, BLACK, "outlined with Color 1");

    paint.set_outline(false);
    assert_pixel!(paint.preview(), 10, 30, BLUE, "the fill reaches the frame");

    paint.set_primary(RED);
    paint.set_outline(true);
    assert_pixel!(paint.preview(), 10, 30, RED, "a new Color 1 redraws it");
}

#[test]
fn the_right_button_swaps_outline_and_fill_colors() {
    let mut paint = PaintDriver::default();
    paint.set_secondary(BLUE);
    paint.set_fill(true);
    paint.select_shape(ShapeKind::Rectangle);
    paint.right_press(10.0, 10.0);
    paint.drag(50.0, 50.0);
    paint.release(50.0, 50.0);
    paint.commit();
    assert_pixel!(paint.image(), 10, 30, BLUE);
    assert_pixel!(paint.image(), 30, 30, BLACK);
}

#[test]
fn shift_draws_regular_shapes_and_snaps_lines() {
    let mut paint = PaintDriver::default();
    paint.select_shape(ShapeKind::Oval);
    paint.set_shift(true);
    drag(&mut paint, (10.0, 10.0), (60.0, 30.0));
    assert_eq!(paint.frame(), Some(RectF::new(10.0, 10.0, 51.0, 51.0)));
    paint.commit();

    let mut paint = PaintDriver::default();
    paint.select(ToolId::Line);
    paint.set_shift(true);
    drag(&mut paint, (10.0, 50.0), (80.0, 54.0));
    paint.commit();
    assert_rect!(paint.image().painted_bounds(), (10, 50, 71, 1), 0);
}

#[test]
fn rotate_turns_an_editable_shape_not_the_image() {
    let mut paint = PaintDriver::default();
    paint.set_secondary(BLACK);
    paint.set_fill(true);
    paint.select_shape(ShapeKind::RightTriangle);
    drag(&mut paint, (10.0, 10.0), (49.0, 29.0));

    paint.rotate_right();
    assert_eq!(paint.image_size(), (100, 100), "the image keeps its size");
    assert_eq!(paint.frame(), Some(RectF::new(10.0, 10.0, 20.0, 40.0)));
    paint.flip_horizontal();
    paint.commit();
    // Right angle: bottom left → (turn) top left → (flip) top right.
    assert_pixel!(paint.image(), 28, 11, BLACK);
    assert_pixel!(paint.image(), 11, 47, WHITE);

    paint.undo();
    assert_blank!(paint.image(), "drawing, turning and flipping: one step");
}

#[test]
fn without_an_editable_shape_rotate_turns_the_image() {
    let mut paint = PaintDriver::new(100, 60);
    paint.select_shape(ShapeKind::Rectangle);
    paint.rotate_right();
    assert_eq!(paint.image_size(), (60, 100));
}

#[test]
fn every_shape_draws_inside_its_frame() {
    for kind in ShapeKind::ALL {
        let mut paint = PaintDriver::default();
        paint.set_line_thickness(3);
        paint.select_shape(kind);
        drag(&mut paint, (10.0, 20.0), (89.0, 79.0));
        paint.commit();
        let bounds = paint
            .image()
            .painted_bounds()
            .unwrap_or_else(|| panic!("{kind:?} drew nothing"));
        assert!(
            bounds.x >= 10 && bounds.y >= 20 && bounds.right() <= 90 && bounds.bottom() <= 80,
            "{kind:?}: {bounds:?}"
        );
        // Every shape touches at least three sides of its frame.
        let sides = [
            bounds.x == 10,
            bounds.y == 20,
            bounds.right() == 90,
            bounds.bottom() == 80,
        ];
        assert!(
            sides.iter().filter(|&&s| s).count() >= 3,
            "{kind:?}: {bounds:?}"
        );
    }
}

#[test]
fn choosing_another_shape_commits_the_editable_one() {
    let mut paint = PaintDriver::default();
    paint.select_shape(ShapeKind::Rectangle);
    drag(&mut paint, (10.0, 10.0), (50.0, 30.0));
    paint.select_shape(ShapeKind::Oval);
    assert_pixel!(paint.image(), 10, 10, BLACK);
    assert_eq!(paint.frame(), None);
}
