use super::*;
use crate::pixels::bitmap::Bitmap;
use crate::pixels::color::Rgba;
use crate::pixels::ops;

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
fn shift_keeps_the_ratio_and_the_opposite_corner() {
    let rect = RectF::new(10.0, 10.0, 40.0, 20.0);
    let r = resize_keeping_ratio(rect, 20.0, 0.0, Grip::BottomRight, 1.0);
    assert_eq!(r, RectF::new(10.0, 10.0, 60.0, 60.0));
    let r = resize_keeping_ratio(rect, -10.0, -30.0, Grip::TopLeft, 1.0);
    assert_eq!((r.right(), r.bottom()), (50.0, 30.0));
    assert_eq!(r.w, r.h);
    // Edge grips ignore the ratio.
    let r = resize_keeping_ratio(rect, 5.0, 0.0, Grip::Right, 1.0);
    assert_eq!(r, RectF::new(10.0, 10.0, 45.0, 20.0));
}

#[test]
fn constrained_boxes_follow_the_drag_direction() {
    let start = Point::new(50.0, 50.0);
    assert_eq!(
        constrain_box(start, Point::new(80.0, 60.0), 1.0),
        Point::new(80.0, 80.0)
    );
    assert_eq!(
        constrain_box(start, Point::new(40.0, 10.0), 1.0),
        Point::new(10.0, 10.0)
    );
    assert_eq!(
        constrain_box(start, Point::new(60.0, 60.0), 2.0),
        Point::new(70.0, 60.0)
    );
}

/// A 3 × 2 bitmap with one marked pixel per corner, turned by `ops::rotate`
/// and by `Orientation::map` (pixel centers), must agree.
#[test]
fn orientation_matches_image_rotation() {
    use Rotation::*;
    let (w, h) = (3, 2);
    let mut src = Bitmap::new(w, h, Rgba::WHITE);
    let colors = [
        Rgba([255, 0, 0, 255]),
        Rgba([0, 255, 0, 255]),
        Rgba([0, 0, 255, 255]),
    ];
    src.set(0, 0, colors[0]);
    src.set(2, 0, colors[1]);
    src.set(0, 1, colors[2]);
    let sequences: &[&[Rotation]] = &[
        &[Right],
        &[Left],
        &[Half],
        &[FlipHorizontal],
        &[FlipVertical],
        &[Right, FlipHorizontal],
        &[FlipVertical, Left],
        &[FlipHorizontal, Right, FlipVertical, Right],
    ];
    for seq in sequences {
        let mut expected = src.clone();
        let mut o = Orientation::default();
        for &r in *seq {
            expected = ops::rotate(&expected, r);
            o = o.then(r);
        }
        for y in 0..h as i32 {
            for x in 0..w as i32 {
                let p = o.map(
                    Point::new(x as f64 + 0.5, y as f64 + 0.5),
                    w as f64,
                    h as f64,
                );
                let (px, py) = (p.x.floor() as i32, p.y.floor() as i32);
                assert_eq!(
                    expected.get(px, py),
                    src.get(x, y),
                    "{seq:?}: ({x}, {y}) mapped to ({px}, {py})"
                );
            }
        }
    }
}
