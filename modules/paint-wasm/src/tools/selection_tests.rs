use super::*;

#[test]
fn grips_are_matched_before_the_body() {
    let rect = RectF::new(10.0, 10.0, 40.0, 40.0);
    assert_eq!(match_grip(rect, Point::new(7.0, 7.0), 1.0), Grip::TopLeft);
    assert_eq!(
        match_grip(rect, Point::new(53.0, 53.0), 1.0),
        Grip::BottomRight
    );
    assert_eq!(match_grip(rect, Point::new(30.0, 7.0), 1.0), Grip::Top);
    assert_eq!(match_grip(rect, Point::new(30.0, 30.0), 1.0), Grip::Body);
    assert_eq!(match_grip(rect, Point::new(90.0, 90.0), 1.0), Grip::None);
}

#[test]
fn grips_keep_their_screen_size_when_zoomed() {
    let rect = RectF::new(10.0, 10.0, 40.0, 40.0);
    // At 800 % a grip is 1/8 as large in image pixels.
    assert_eq!(match_grip(rect, Point::new(7.0, 7.0), 0.125), Grip::None);
    assert_eq!(match_grip(rect, Point::new(9.5, 9.5), 0.125), Grip::TopLeft);
}

#[test]
fn resize_from_the_top_left_keeps_the_bottom_right() {
    let rect = RectF::new(10.0, 10.0, 40.0, 40.0);
    let r = resize_or_move(rect, -5.0, -5.0, Grip::TopLeft);
    assert_eq!(r, RectF::new(5.0, 5.0, 45.0, 45.0));
    let moved = resize_or_move(rect, 3.0, 4.0, Grip::Body);
    assert_eq!(moved, RectF::new(13.0, 14.0, 40.0, 40.0));
}

#[test]
fn scale_into_doubles_each_pixel() {
    let mut src = Bitmap::new(2, 1, Rgba::WHITE);
    src.set(1, 0, Rgba::BLACK);
    let mut out = Bitmap::new(4, 2, Rgba::TRANSPARENT);
    scale_into(&src, 4, 2, |x, y, c| {
        out.set(x, y, c);
    });
    assert_eq!(out.get(1, 1), Some(Rgba::WHITE));
    assert_eq!(out.get(2, 0), Some(Rgba::BLACK));
    assert_eq!(out.get(3, 1), Some(Rgba::BLACK));
}
