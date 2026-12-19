//! Unit tests for `dab.rs`, a child module of it (private items are visible).

use super::*;

#[test]
fn diameter_one_paints_one_pixel() {
    let mut layer = Layer::new(5, 5, Rgba::TRANSPARENT);
    draw_disc(&mut layer, Point::new(2.3, 2.7), 1, Rgba::BLACK);
    assert_eq!(layer.content(), Rect::new(2, 2, 1, 1));
}

#[test]
#[ignore = "known bug: a 1 px disc centered on a pixel corner paints nothing \
            (no pixel center is within radius 0.5); fix with the phase 4 pencil"]
fn diameter_one_at_whole_coordinates_paints_one_pixel() {
    let mut layer = Layer::new(5, 5, Rgba::TRANSPARENT);
    draw_disc(&mut layer, Point::new(2.0, 2.0), 1, Rgba::BLACK);
    assert!(layer.content().is_some());
}

#[test]
fn disc_is_round_and_clipped() {
    let mut layer = Layer::new(20, 20, Rgba::TRANSPARENT);
    draw_disc(&mut layer, Point::new(10.0, 10.0), 8, Rgba::BLACK);
    assert_eq!(layer.content(), Rect::new(6, 6, 8, 8));
    let b = layer.bitmap();
    assert_eq!(b.get(9, 9), Some(Rgba::BLACK));
    assert_eq!(b.get(6, 6), Some(Rgba::TRANSPARENT), "corner stays empty");

    let mut edge = Layer::new(20, 20, Rgba::TRANSPARENT);
    draw_disc(&mut edge, Point::new(0.0, 0.0), 8, Rgba::BLACK);
    assert_eq!(edge.content(), Rect::new(0, 0, 4, 4));
}
