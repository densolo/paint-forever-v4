use super::*;

#[test]
fn scale_into_doubles_each_pixel() {
    let mut src = Bitmap::new(2, 1, Rgba::WHITE);
    src.set(1, 0, Rgba::BLACK);
    let mut out = Bitmap::new(4, 2, Rgba::TRANSPARENT);
    scale_into(&src, 4, 2, |x, y, c| {
        out.set(x, y, c);
    });
    assert_eq!(out.get(1, 1), Some(Rgba::WHITE));
    assert_eq!(out.get(2, 0), Some(Rgba::BLACK));
    assert_eq!(out.get(3, 1), Some(Rgba::BLACK));
}
