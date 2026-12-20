use super::*;

fn collect(f: impl FnOnce(&mut dyn FnMut(i32, i32))) -> Vec<(i32, i32)> {
    let mut out = Vec::new();
    f(&mut |x, y| out.push((x, y)));
    out.sort();
    out
}

fn bounds(pixels: &[(i32, i32)]) -> (i32, i32, i32, i32) {
    let x0 = pixels.iter().map(|p| p.0).min().unwrap();
    let y0 = pixels.iter().map(|p| p.1).min().unwrap();
    let x1 = pixels.iter().map(|p| p.0).max().unwrap();
    let y1 = pixels.iter().map(|p| p.1).max().unwrap();
    (x0, y0, x1 - x0 + 1, y1 - y0 + 1)
}

#[test]
fn line_pixels_are_the_same_in_both_directions() {
    let forward = line_pixels((0, 0), (7, 3));
    let mut backward = line_pixels((7, 3), (0, 0));
    backward.reverse();
    assert_eq!(forward, backward);
    assert_eq!(forward.first(), Some(&(0, 0)));
    assert_eq!(forward.last(), Some(&(7, 3)));
    assert_eq!(forward.len(), 8);
}

#[test]
fn width_one_dot_is_the_pixel_under_the_point() {
    let p = Point::new(10.0, 20.0);
    let pixels = collect(|plot| hard_segment(p, p, 1, &mut |x, y| plot(x, y)));
    assert_eq!(pixels, vec![(10, 20)]);
}

#[test]
fn hard_segments_are_exactly_as_wide_as_the_pen() {
    for width in 1..=12u32 {
        let a = Point::new(10.0, 50.0);
        let b = Point::new(60.0, 50.0);
        let pixels = collect(|plot| hard_segment(a, b, width, &mut |x, y| plot(x, y)));
        let (_, _, _, h) = bounds(&pixels);
        assert_eq!(h, width as i32, "width {width}");
    }
}

#[test]
fn odd_pen_is_centered_on_the_pixel() {
    let a = Point::new(10.0, 50.0);
    let b = Point::new(60.0, 50.0);
    let pixels = collect(|plot| hard_segment(a, b, 3, &mut |x, y| plot(x, y)));
    let (_, y, _, h) = bounds(&pixels);
    assert_eq!((y, h), (49, 3));
}

#[test]
fn square_segment_click_is_a_square() {
    let p = Point::new(50.0, 50.0);
    let pixels = collect(|plot| square_segment(p, p, 10, &mut |x, y| plot(x, y)));
    assert_eq!(bounds(&pixels), (45, 45, 10, 10));
    assert_eq!(pixels.len(), 100);
}

#[test]
fn soft_segment_covers_the_center_fully() {
    let mut center = 0.0;
    let mut far = 0.0;
    soft_segment(
        Point::new(10.5, 10.5),
        Point::new(30.5, 10.5),
        3.0,
        &mut |x, y, c| {
            if (x, y) == (20, 10) {
                center = c;
            }
            if (x, y) == (20, 14) {
                far = c;
            }
        },
    );
    assert_eq!(center, 1.0);
    assert!(far < 0.6, "edge coverage {far}");
}

#[test]
fn polygon_fill_of_a_square() {
    let square = [
        Point::new(5.0, 5.0),
        Point::new(15.0, 5.0),
        Point::new(15.0, 15.0),
        Point::new(5.0, 15.0),
    ];
    let pixels = collect(|plot| fill_polygon(&square, &mut |x, y| plot(x, y)));
    assert_eq!(bounds(&pixels), (5, 5, 10, 10));
    assert_eq!(pixels.len(), 100);
}

#[test]
fn polygon_fill_of_a_triangle_is_half_its_box() {
    let triangle = [
        Point::new(0.0, 0.0),
        Point::new(20.0, 0.0),
        Point::new(0.0, 20.0),
    ];
    let pixels = collect(|plot| fill_polygon(&triangle, &mut |x, y| plot(x, y)));
    assert!((190..=210).contains(&pixels.len()), "{}", pixels.len());
}
