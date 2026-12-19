//! Unit tests for `bitmap.rs`, a child module of it (private items are visible).

use super::*;

fn rect(x: i32, y: i32, w: i32, h: i32) -> Rect {
    Rect::new(x, y, w, h).unwrap()
}

#[test]
fn set_outside_is_ignored() {
    let mut b = Bitmap::new(4, 4, Rgba::WHITE);
    assert!(!b.set(-1, 0, Rgba::BLACK));
    assert!(!b.set(4, 0, Rgba::BLACK));
    assert_eq!(b, Bitmap::new(4, 4, Rgba::WHITE));
}

#[test]
fn copy_and_swap_round_trip() {
    let mut b = Bitmap::new(5, 5, Rgba::WHITE);
    b.fill_rect(rect(1, 1, 2, 3), Rgba::BLACK);
    let r = rect(0, 0, 3, 3);
    let mut saved = b.copy_rect(r);
    let original = b.clone();

    b.fill_rect(r, Rgba::rgb(255, 0, 0));
    b.swap_rect(r, &mut saved);
    assert_eq!(b, original, "swap restores the copied pixels");
    assert!(saved.chunks_exact(4).all(|p| p == [255, 0, 0, 255]));
}

#[test]
fn fill_rect_clips() {
    let mut b = Bitmap::new(3, 3, Rgba::WHITE);
    b.fill_rect(rect(2, 2, 10, 10), Rgba::BLACK);
    assert_eq!(b.get(2, 2), Some(Rgba::BLACK));
    assert_eq!(b.get(1, 1), Some(Rgba::WHITE));
}

#[test]
fn blend_from_only_touches_rect() {
    let mut dst = Bitmap::new(4, 4, Rgba::WHITE);
    let src = Bitmap::new(4, 4, Rgba::BLACK);
    dst.blend_from(&src, rect(1, 1, 2, 2));
    assert_eq!(dst.get(1, 1), Some(Rgba::BLACK));
    assert_eq!(dst.get(2, 2), Some(Rgba::BLACK));
    assert_eq!(dst.get(0, 0), Some(Rgba::WHITE));
    assert_eq!(dst.get(3, 3), Some(Rgba::WHITE));
}

#[test]
fn layer_tracks_content_and_damage() {
    let mut layer = Layer::new(10, 10, Rgba::TRANSPARENT);
    layer.set(2, 3, Rgba::BLACK);
    layer.set(5, 1, Rgba::BLACK);
    layer.set(50, 50, Rgba::BLACK);
    assert_eq!(layer.content(), Rect::new(2, 1, 4, 3));
    assert_eq!(layer.take_damage(), Rect::new(2, 1, 4, 3));
    assert_eq!(layer.take_damage(), None);

    layer.clear();
    assert_eq!(layer.content(), None);
    assert_eq!(layer.take_damage(), Rect::new(2, 1, 4, 3));
    assert_eq!(layer.bitmap().get(2, 3), Some(Rgba::TRANSPARENT));
}
