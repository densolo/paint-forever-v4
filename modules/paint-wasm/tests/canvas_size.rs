//! Port of `CanvasSizeTests.swift`: canvas grips and the Resize and Skew
//! dialog.

#[macro_use]
mod support;
use support::*;

fn setup() -> PaintDriver {
    let mut paint = PaintDriver::default();
    paint.open(make_image(100, 100, WHITE, &[((0, 0, 50, 50), RED)]));
    paint
}

#[test]
fn grip_enlarges_canvas_keeping_content_top_left() {
    let mut paint = setup();
    paint.drag_canvas_grip(150, 120);
    assert_eq!(paint.image_size(), (150, 120));
    assert_rect!(paint.image().bounds_of(RED), (0, 0, 50, 50), 0);
}

#[test]
fn grip_shrinks_canvas_cropping_bottom_right() {
    let mut paint = setup();
    paint.drag_canvas_grip(30, 40);
    assert_eq!(paint.image_size(), (30, 40));
    assert_eq!(paint.image().count_of(RED), 30 * 40);
}

#[test]
fn grip_resize_is_one_undo_step() {
    let mut paint = setup();
    paint.drag_canvas_grip(150, 120);
    paint.undo();
    assert_eq!(paint.image_size(), (100, 100));
    assert_eq!(paint.image().count_of(RED), 50 * 50);
}

#[test]
fn enlarged_area_is_white() {
    let mut paint = setup();
    paint.drag_canvas_grip(150, 120);
    assert_pixel!(paint.image(), 140, 110, WHITE);
}

#[test]
fn resize_scales_image() {
    let mut paint = setup();
    paint.resize_dialog(50, 50, 0.0, 0.0);
    assert_eq!(paint.image_size(), (50, 50));
    assert_rect!(paint.image().bounds_of(RED), (0, 0, 25, 25), 1);
}

#[test]
fn resize_is_one_undo_step() {
    let mut paint = setup();
    paint.resize_dialog(50, 50, 0.0, 0.0);
    paint.undo();
    assert_eq!(paint.image_size(), (100, 100));
}

#[test]
fn horizontal_skew_widens_image() {
    let mut paint = setup();
    paint.resize_dialog(100, 100, 10.0, 0.0);
    // 100 + 100 * tan(10°) = 117.6
    let (w, h) = paint.image_size();
    assert!((w as i32 - 117).abs() <= 1, "width {w}");
    assert_eq!(h, 100);
}

#[test]
fn skewed_corners_are_white() {
    let mut paint = setup();
    paint.open(make_image(100, 100, RED, &[]));
    paint.resize_dialog(100, 100, 20.0, 0.0);
    let (w, h) = paint.image_size();
    let (w, h) = (w as i32, h as i32);
    assert_pixel!(paint.image(), 2, 2, WHITE, "corner exposed by the skew");
    assert_pixel!(paint.image(), w - 3, h - 3, WHITE);
    assert_pixel!(paint.image(), w / 2, 50, RED);
}

#[test]
fn vertical_skew_makes_image_taller() {
    let mut paint = setup();
    paint.resize_dialog(100, 100, 0.0, 20.0);
    // 100 + 100 * tan(20°) = 136.4
    let (w, h) = paint.image_size();
    assert_eq!(w, 100);
    assert!((h as i32 - 136).abs() <= 1, "height {h}");
}
