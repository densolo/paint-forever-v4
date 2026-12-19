//! Unit tests for `geom.rs`, a child module of it (private items are visible).

use super::*;

#[test]
fn empty_rects_are_none() {
    assert_eq!(Rect::new(0, 0, 0, 5), None);
    assert_eq!(Rect::new(0, 0, 5, -1), None);
}

#[test]
fn union_and_intersect() {
    let a = Rect::new(0, 0, 10, 10).unwrap();
    let b = Rect::new(5, 5, 10, 10).unwrap();
    assert_eq!(a.union(&b), Rect::new(0, 0, 15, 15).unwrap());
    assert_eq!(a.intersect(&b), Rect::new(5, 5, 5, 5));
    let c = Rect::new(20, 20, 1, 1).unwrap();
    assert_eq!(a.intersect(&c), None);
}

#[test]
fn union_into_accumulates() {
    let mut acc = None;
    union_into(&mut acc, None);
    assert_eq!(acc, None);
    union_into(&mut acc, Rect::new(1, 1, 2, 2));
    union_into(&mut acc, Rect::new(4, 0, 1, 1));
    assert_eq!(acc, Rect::new(1, 0, 4, 3));
}
