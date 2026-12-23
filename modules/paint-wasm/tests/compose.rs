//! Composing a picture from pasted images and copying it back out: paste one
//! or two images, scale one with a grip, draw an arrow, add text, then
//! Select all and Copy. This is the everyday "annotate a screenshot" flow;
//! each step has its own tests elsewhere, these check the hand-offs between
//! them and what Copy returns.

#[macro_use]
mod support;
use paint_wasm::pixels::bitmap::Bitmap;
use support::*;

fn drag(paint: &mut PaintDriver, from: (f64, f64), to: (f64, f64)) {
    paint.press(from.0, from.1);
    paint.drag(to.0, to.1);
    paint.release(to.0, to.1);
}

/// Text as the text tool hands it to the core: a transparent box with ink
/// in it.
fn text_box() -> Bitmap {
    make_image(30, 10, CLEAR, &[((5, 2, 20, 6), BLUE)])
}

#[test]
fn paste_two_images_scale_one_annotate_and_copy_back() {
    let mut paint = PaintDriver::new(200, 150);

    paint.paste_image(make_image(60, 40, RED, &[]));
    paint.paste_image_at(make_image(40, 20, GREEN, &[]), 100.0, 10.0);
    // The second paste commits the first in place.
    assert_rect!(paint.image().bounds_of(RED), (0, 0, 60, 40), 0);
    assert_eq!(
        paint.image().count_of(GREEN),
        0,
        "the second image still floats"
    );

    // The bottom-right grip sits just outside the corner (140, 30).
    drag(&mut paint, (143.0, 33.0), (163.0, 43.0));
    assert_eq!(paint.selection_size(), Some((60.0, 30.0)));

    paint.select_shape(ShapeKind::ArrowRight);
    // Picking a tool commits the scaled image.
    assert_rect!(paint.image().bounds_of(GREEN), (100, 10, 60, 30), 1);
    drag(&mut paint, (20.0, 80.0), (80.0, 120.0));

    paint.stamp(110, 100, &text_box());
    let arrow = paint
        .image()
        .bounds_of(BLACK)
        .expect("the text commits the arrow");
    assert!(
        arrow.x >= 20 && arrow.y >= 80 && arrow.right() <= 81 && arrow.bottom() <= 121,
        "the arrow stays in its frame: {arrow:?}"
    );
    assert_rect!(paint.image().bounds_of(BLUE), (115, 102, 20, 6), 0);
    assert_pixel!(
        paint.image(),
        111,
        101,
        WHITE,
        "the text box's background is transparent"
    );

    paint.select_all();
    let copied = paint
        .copy_selection()
        .expect("Select all + Copy returns the picture");
    assert_eq!((copied.width(), copied.height()), (200, 150));
    assert_eq!(
        copied.data(),
        paint.image().data(),
        "the copy is the composed image"
    );

    // Each step undoes on its own, newest first.
    paint.undo();
    assert_eq!(paint.image().count_of(BLUE), 0, "undo removes the text");
    assert!(paint.image().count_of(BLACK) > 0);
    paint.undo();
    assert_eq!(paint.image().count_of(BLACK), 0, "then the arrow");
    assert!(paint.image().count_of(GREEN) > 0);
    paint.undo();
    assert_eq!(paint.image().count_of(GREEN), 0, "then the scaled image");
    assert_eq!(paint.image().count_of(RED), 60 * 40);
    paint.undo();
    assert_blank!(paint.image(), "then the first image");
    assert!(!paint.can_undo());
}

#[test]
fn copy_returns_only_the_selected_area() {
    let mut paint = PaintDriver::new(100, 100);
    paint.open(make_image(100, 100, WHITE, &[((20, 20, 10, 10), RED)]));
    paint.select(ToolId::RectSelect);
    drag(&mut paint, (15.0, 15.0), (35.0, 35.0));

    let copied = paint.copy_selection().expect("a selection to copy");
    let size = paint
        .selection_size()
        .expect("the selection is still there after Copy");
    assert_eq!((copied.width() as f64, copied.height() as f64), size);
    assert_rect!(copied.bounds_of(RED), (5, 5, 10, 10), 0);
    assert_pixel!(copied, 0, 0, WHITE);
}

#[test]
fn a_pasted_image_scaled_with_a_grip_can_be_copied_before_it_is_committed() {
    let mut paint = PaintDriver::new(200, 150);
    paint.paste_image(make_image(40, 20, GREEN, &[]));
    drag(&mut paint, (43.0, 23.0), (63.0, 33.0));

    let copied = paint
        .copy_selection()
        .expect("the floating image is still selected");
    assert_eq!((copied.width(), copied.height()), (60, 30));
    assert_eq!(copied.count_of(GREEN), 60 * 30, "copied at its new size");
    assert_eq!(
        paint.selection_size(),
        Some((60.0, 30.0)),
        "Copy keeps the selection"
    );
    assert_eq!(
        paint.image().count_of(GREEN),
        0,
        "and leaves the image floating"
    );
}

#[test]
fn copying_without_a_selection_copies_nothing() {
    let mut paint = PaintDriver::new(100, 100);
    paint.select(ToolId::Pencil);
    paint.stroke(&[(10.0, 10.0), (50.0, 50.0)]);

    assert!(
        paint.copy_selection().is_none(),
        "as in MS Paint, Copy needs a selection"
    );
}
