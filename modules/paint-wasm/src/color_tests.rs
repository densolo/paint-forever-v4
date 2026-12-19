//! Unit tests for `color.rs`, a child module of it (private items are visible).

use super::*;

#[test]
fn opaque_source_replaces() {
    assert_eq!(Rgba::BLACK.over(Rgba::WHITE), Rgba::BLACK);
}

#[test]
fn transparent_source_keeps_destination() {
    assert_eq!(Rgba::TRANSPARENT.over(Rgba::WHITE), Rgba::WHITE);
}

#[test]
fn half_black_over_white_is_grey() {
    let out = Rgba([0, 0, 0, 128]).over(Rgba::WHITE);
    assert_eq!(out.0[3], 255);
    assert!((126..=128).contains(&out.0[0]), "got {:?}", out);
}

#[test]
fn over_transparent_keeps_source_color() {
    let out = Rgba([200, 10, 30, 100]).over(Rgba::TRANSPARENT);
    assert_eq!(out, Rgba([200, 10, 30, 100]));
}
