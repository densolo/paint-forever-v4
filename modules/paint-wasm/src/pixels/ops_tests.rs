use super::*;
use crate::pixels::geom::Rect;

fn marked() -> Bitmap {
    // 4 × 2: red top-left, blue top-right.
    let mut b = Bitmap::new(4, 2, Rgba::WHITE);
    b.set(0, 0, Rgba::rgb(255, 0, 0));
    b.set(3, 0, Rgba::rgb(0, 0, 255));
    b
}

#[test]
fn rotations_move_the_corners() {
    let red = Rgba::rgb(255, 0, 0);
    let right = rotate(&marked(), Rotation::Right);
    assert_eq!((right.width(), right.height()), (2, 4));
    assert_eq!(right.get(1, 0), Some(red));
    let left = rotate(&marked(), Rotation::Left);
    assert_eq!(left.get(0, 3), Some(red));
    let half = rotate(&marked(), Rotation::Half);
    assert_eq!(half.get(3, 1), Some(red));
    assert_eq!(
        rotate(&marked(), Rotation::FlipHorizontal).get(3, 0),
        Some(red)
    );
    assert_eq!(
        rotate(&marked(), Rotation::FlipVertical).get(0, 1),
        Some(red)
    );
}

#[test]
fn scale_halves_a_block() {
    let mut b = Bitmap::new(10, 10, Rgba::WHITE);
    b.fill_rect(Rect::new(0, 0, 4, 4).unwrap(), Rgba::BLACK);
    let s = scale(&b, 5, 5);
    assert_eq!(s.get(0, 0), Some(Rgba::BLACK));
    assert_eq!(s.get(1, 1), Some(Rgba::BLACK));
    assert_eq!(s.get(3, 3), Some(Rgba::WHITE));
}

#[test]
fn scale_up_is_nearest_neighbor() {
    let s = scale(&marked(), 8, 4);
    assert_eq!(s.get(1, 1), Some(Rgba::rgb(255, 0, 0)));
    assert_eq!(s.get(2, 0), Some(Rgba::WHITE));
}

#[test]
fn canvas_size_keeps_the_top_left() {
    let c = canvas_size(&marked(), 6, 3, Rgba::WHITE);
    assert_eq!(c.get(0, 0), Some(Rgba::rgb(255, 0, 0)));
    assert_eq!(c.get(5, 2), Some(Rgba::WHITE));
    let small = canvas_size(&marked(), 2, 1, Rgba::WHITE);
    assert_eq!((small.width(), small.height()), (2, 1));
}

#[test]
fn zero_skew_is_identity() {
    let s = skew(&marked(), 0.0, 0.0, Rgba::WHITE);
    assert_eq!(s, marked());
}
