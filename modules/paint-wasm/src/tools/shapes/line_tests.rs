use super::*;

#[test]
fn distance_to_segment_is_perpendicular_inside_and_to_the_ends_outside() {
    let (a, b) = (Point::new(0.0, 0.0), Point::new(10.0, 0.0));
    assert_eq!(distance_to_segment(Point::new(5.0, 3.0), a, b), 3.0);
    assert_eq!(distance_to_segment(Point::new(13.0, 4.0), a, b), 5.0);
    assert_eq!(distance_to_segment(Point::new(-3.0, 0.0), a, b), 3.0);
    // A zero-length line is a point.
    assert_eq!(distance_to_segment(Point::new(3.0, 4.0), a, a), 5.0);
}
