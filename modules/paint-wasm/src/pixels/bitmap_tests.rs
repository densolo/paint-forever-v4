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
    let (pixels, _) = saved.as_chunks::<4>();
    assert!(pixels.iter().all(|p| *p == [255, 0, 0, 255]));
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

/// The definition `draw_scaled` must match, one pixel at a time.
fn draw_scaled_slowly(out: &mut Bitmap, src: &Bitmap, dest: Rect, skip: Option<Rgba>) {
    for y in 0..dest.h {
        for x in 0..dest.w {
            let sx = x * src.width() as i32 / dest.w;
            let sy = y * src.height() as i32 / dest.h;
            let c = src.get(sx, sy).unwrap();
            if c.alpha() > 0 && Some(c) != skip {
                out.set(dest.x + x, dest.y + y, c);
            }
        }
    }
}

#[test]
fn draw_scaled_matches_its_definition() {
    let red = Rgba::rgb(255, 0, 0);
    let mut src = Bitmap::new(5, 4, red);
    for i in 0..5 {
        src.set(i, i % 4, Rgba::rgb(i as u8 * 40, 9, 200));
    }
    src.set(2, 0, Rgba::TRANSPARENT);
    src.set(3, 1, Rgba::WHITE);
    // As is, enlarged, reduced; inside, over each edge, and outside.
    for (w, h) in [(5, 4), (5, 9), (13, 4), (12, 11), (3, 2), (1, 1)] {
        for (x, y) in [(2, 3), (-3, 1), (1, -2), (8, 7), (-1, -1), (50, 0)] {
            for skip in [None, Some(Rgba::WHITE)] {
                let below = Bitmap::new(10, 9, Rgba::rgb(1, 2, 3));
                let (mut fast, mut slow) = (below.clone(), below);
                fast.draw_scaled(&src, rect(x, y, w, h), skip);
                draw_scaled_slowly(&mut slow, &src, rect(x, y, w, h), skip);
                assert_eq!(fast, slow, "{w}x{h} at {x},{y}, skip {skip:?}");
            }
        }
    }
}
