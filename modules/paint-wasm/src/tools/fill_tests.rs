//! Unit tests for `fill.rs`, a child module of it (private items are visible).

use super::*;

fn count(spans: &[(i32, i32, i32)]) -> i32 {
    spans.iter().map(|(_, a, b)| b - a).sum()
}

#[test]
fn region_stops_at_other_colors() {
    let mut image = Bitmap::new(5, 5, Rgba::WHITE);
    // A vertical black wall at x = 2.
    image.fill_rect(Rect::new(2, 0, 1, 5).unwrap(), Rgba::BLACK);
    let (spans, bounds) = flood_region(&image, 0, 0, Rgba::rgb(255, 0, 0)).unwrap();
    assert_eq!(count(&spans), 10);
    assert_eq!(bounds, Rect::new(0, 0, 2, 5).unwrap());
}

#[test]
fn region_follows_a_winding_corridor() {
    // A white U shape inside black: the fill must go down, across and up.
    let mut image = Bitmap::new(5, 5, Rgba::BLACK);
    for y in 0..5 {
        image.set(0, y, Rgba::WHITE);
        image.set(4, y, Rgba::WHITE);
    }
    for x in 0..5 {
        image.set(x, 4, Rgba::WHITE);
    }
    let (spans, _) = flood_region(&image, 0, 0, Rgba::rgb(255, 0, 0)).unwrap();
    assert_eq!(count(&spans), 13);
}

#[test]
fn same_color_or_outside_is_none() {
    let image = Bitmap::new(3, 3, Rgba::WHITE);
    assert!(flood_region(&image, 1, 1, Rgba::WHITE).is_none());
    assert!(flood_region(&image, -1, 1, Rgba::BLACK).is_none());
}
