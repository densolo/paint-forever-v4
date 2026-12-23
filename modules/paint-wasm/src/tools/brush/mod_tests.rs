use super::*;

#[test]
fn every_style_offers_four_sizes_like_swift() {
    for style in BrushStyle::ALL {
        assert_eq!(style.thicknesses().len(), 4, "{style:?}");
    }
}

#[test]
fn textures_load_with_their_converted_sizes() {
    // 120 px wide before the seamless cross-fade drops a quarter of it.
    assert_eq!(
        (texture::crayon().width(), texture::crayon().height()),
        (90, 80)
    );
    assert_eq!(texture::oil().height(), 80);
    assert_eq!(texture::pencil().height(), 80);
}

#[test]
fn texture_sampling_wraps_along_the_stroke() {
    let t = texture::crayon();
    let w = t.width() as f64;
    assert!((t.sample(10.0, 40.0) - t.sample(10.0 + w, 40.0)).abs() < 1e-9);
}
