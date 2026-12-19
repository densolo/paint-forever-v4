//! Unit tests for `layer.rs`, a child module of it (private items are visible).

use super::*;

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
