use super::*;

#[test]
fn paint_marks_exactly_the_plotted_area() {
    let mut layer = Layer::new(20, 20, Rgba::TRANSPARENT);
    paint(&mut layer, Rgba::BLACK, |plot| {
        plot(3, 4);
        plot(7, 9);
        plot(-5, 2); // outside: ignored
    });
    assert_eq!(layer.content(), Rect::new(3, 4, 5, 6));
    assert_eq!(layer.bitmap().get(7, 9), Some(Rgba::BLACK));
}

#[test]
fn settings_pick_the_color_by_button() {
    let s = Settings::default();
    assert_eq!(s.color(Button::Primary), Rgba::BLACK);
    assert_eq!(s.color(Button::Secondary), Rgba::WHITE);
}
