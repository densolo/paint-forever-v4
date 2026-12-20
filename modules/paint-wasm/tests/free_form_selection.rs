//! Port of `FreeFormSelectionToolTests.swift`.

#[macro_use]
mod support;
use support::*;

const SQUARE: (i32, i32, i32, i32) = (10, 10, 20, 20);

fn setup() -> PaintDriver {
    let mut paint = PaintDriver::default();
    paint.open(make_image(100, 100, WHITE, &[(SQUARE, RED)]));
    paint.select(ToolId::FreeSelect);
    paint
}

const OUTLINE: [(f64, f64); 4] = [(5.0, 5.0), (35.0, 5.0), (35.0, 35.0), (5.0, 35.0)];

#[test]
fn outline_creates_selection_with_bounding_size() {
    let mut paint = setup();
    paint.stroke(&OUTLINE);

    assert!(paint.has_selection());
    assert_eq!(paint.selection_size(), Some((30.0, 30.0)));
}

#[test]
fn move_whole_square() {
    let mut paint = setup();
    paint.stroke(&OUTLINE);

    paint.stroke(&[(20.0, 20.0), (70.0, 70.0)]);
    paint.commit();

    assert_rect!(paint.image().bounds_of(RED), (60, 60, 20, 20), 1);
    assert_pixel!(paint.image(), 20, 20, WHITE);
}

#[test]
fn moves_only_what_is_inside_the_outline() {
    let mut paint = setup();
    // Triangle over the top-left half of the square.
    paint.stroke(&[(5.0, 5.0), (35.0, 5.0), (5.0, 35.0)]);

    // Grab inside the triangle, clear of the corner grip.
    paint.stroke(&[(15.0, 15.0), (65.0, 65.0)]);
    paint.commit();

    assert_pixel!(paint.image(), 65, 65, RED, "inside the triangle: moved");
    assert_pixel!(paint.image(), 15, 15, WHITE, "inside the triangle: vacated");
    assert_pixel!(paint.image(), 27, 27, RED, "outside the triangle: stays");
    assert_pixel!(
        paint.image(),
        77,
        77,
        WHITE,
        "outside the triangle: not moved"
    );
}

#[test]
fn move_is_one_undo_step() {
    let mut paint = setup();
    paint.stroke(&OUTLINE);
    paint.stroke(&[(20.0, 20.0), (70.0, 70.0)]);
    paint.commit();

    paint.undo();

    assert_rect!(paint.image().bounds_of(RED), SQUARE, 0);
}

/// New here: the outline in progress is reported for the overlay.
#[test]
fn outline_is_reported_while_drawing() {
    let mut paint = setup();
    paint.press(5.0, 5.0);
    paint.drag(35.0, 5.0);
    paint.drag(35.0, 35.0);

    assert_eq!(paint.doc.overlay().outline.len(), 3);
    assert_eq!(paint.drawing_size(), Some((30.0, 30.0)));
    paint.release(5.0, 35.0);
}
