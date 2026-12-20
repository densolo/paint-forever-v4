//! Port of `BrushToolTests.swift`: one stroke per brush style. Brush strokes
//! are textured or random, so these check where paint lands, not exact
//! pixels.

#[macro_use]
mod support;
use support::*;

fn is_painted(c: Rgba) -> bool {
    !is_close(c, WHITE, 4)
}

/// True if `pixel` is `color` blended over white (any opacity), allowing
/// some rounding.
fn is_shade(color: Rgba, pixel: Rgba) -> bool {
    let channels: Vec<(f64, f64)> = (0..3)
        .map(|i| (color.0[i] as f64, pixel.0[i] as f64))
        .collect();
    let alphas: Vec<f64> = channels
        .iter()
        .filter(|(c, _)| *c != 255.0)
        .map(|(c, p)| (255.0 - p) / (255.0 - c))
        .collect();
    let Some(alpha) = alphas.into_iter().reduce(f64::max) else {
        return true;
    };
    channels
        .iter()
        .all(|(c, p)| ((255.0 - alpha * (255.0 - c)) - p).abs() <= 40.0)
}

fn assert_paints_along_stroke(style: BrushStyle, color: Rgba) {
    let mut paint = PaintDriver::default();
    paint.set_primary(color);
    paint.select_brush(style);
    let reach = paint.brush_thickness() as i32 * 2 + 10;

    paint.stroke(&[(20.0, 50.0), (80.0, 50.0)]);

    let image = paint.image();
    let name = format!("{style:?}");
    let bounds = image
        .bounds_where(is_painted)
        .unwrap_or_else(|| panic!("{name} painted nothing"));
    assert!(
        image.count_where(None, is_painted) > 20,
        "{name} painted almost nothing"
    );
    assert!(
        bounds.x >= 20 - reach,
        "{name} paints left of the stroke: {bounds:?}"
    );
    assert!(
        bounds.right() - 1 <= 80 + reach,
        "{name} paints right of the stroke: {bounds:?}"
    );
    assert!(
        bounds.y >= 50 - reach,
        "{name} paints above the stroke: {bounds:?}"
    );
    assert!(
        bounds.bottom() - 1 <= 50 + reach,
        "{name} paints below the stroke: {bounds:?}"
    );
    assert!(
        bounds.w > 40,
        "{name} should cover most of the stroke: {bounds:?}"
    );
    let off = image.count_where(None, |c| is_painted(c) && !is_shade(color, c));
    assert_eq!(off, 0, "{name} paints in a color other than {color:?}");
}

#[test]
fn brush() {
    assert_paints_along_stroke(BrushStyle::Brush, BLACK);
}

#[test]
fn calligraphy_brush_1() {
    assert_paints_along_stroke(BrushStyle::Calligraphy1, BLACK);
}

#[test]
fn calligraphy_brush_2() {
    assert_paints_along_stroke(BrushStyle::Calligraphy2, BLACK);
}

#[test]
fn airbrush() {
    assert_paints_along_stroke(BrushStyle::Airbrush, BLACK);
}

#[test]
fn oil_brush() {
    assert_paints_along_stroke(BrushStyle::Oil, BLACK);
}

#[test]
fn crayon() {
    assert_paints_along_stroke(BrushStyle::Crayon, BLACK);
}

#[test]
fn marker() {
    assert_paints_along_stroke(BrushStyle::Marker, BLACK);
}

#[test]
fn natural_pencil() {
    assert_paints_along_stroke(BrushStyle::NaturalPencil, BLACK);
}

/// The Swift watercolor brush painted nothing (a known gap); this one does.
#[test]
fn watercolor_brush() {
    assert_paints_along_stroke(BrushStyle::Watercolor, BLACK);
}

/// Texture brushes used to crash with any color other than black.
#[test]
fn brushes_paint_in_color() {
    for style in BrushStyle::ALL {
        for color in [BLUE, RED, Rgba([255, 200, 0, 255])] {
            assert_paints_along_stroke(style, color);
        }
    }
}

#[test]
fn catalog_is_covered() {
    assert_eq!(BrushStyle::ALL.len(), 9, "add a test for each new brush");
}

#[test]
fn selecting_brush_picks_supported_thickness() {
    let mut paint = PaintDriver::default();
    for style in BrushStyle::ALL {
        paint.set_brush_thickness(999);
        paint.select_brush(style);
        assert!(
            style.thicknesses().contains(&paint.brush_thickness()),
            "{style:?} thickness {}",
            paint.brush_thickness()
        );
    }
}

#[test]
fn stroke_is_one_undo_step() {
    let mut paint = PaintDriver::default();
    paint.select_brush(BrushStyle::Brush);
    paint.stroke(&[(10.0, 30.0), (90.0, 30.0)]);
    paint.stroke(&[(10.0, 70.0), (90.0, 70.0)]);

    paint.undo();

    let around = |y: i32| Rect::new(0, y - 15, 100, 30);
    assert!(paint.image().count_where(around(30), is_painted) > 0);
    assert_eq!(paint.image().count_where(around(70), is_painted), 0);
}

/// New here: overlapping parts of one stroke don't get darker (one stroke
/// is one coat of paint, as in MS Paint's marker).
#[test]
fn marker_overlap_within_a_stroke_does_not_darken() {
    let mut paint = PaintDriver::default();
    paint.select_brush(BrushStyle::Marker);
    paint.stroke(&[(20.0, 50.0), (80.0, 50.0), (20.0, 50.0)]);
    let a = paint.image().pixel(50, 50);

    let mut single = PaintDriver::default();
    single.select_brush(BrushStyle::Marker);
    single.stroke(&[(20.0, 50.0), (80.0, 50.0)]);

    assert!(is_close(a, single.image().pixel(50, 50), 2));
}

/// The airbrush keeps spraying while the mouse is held still.
#[test]
fn airbrush_sprays_while_held() {
    let mut paint = PaintDriver::default();
    paint.select_brush(BrushStyle::Airbrush);
    paint.press(50.0, 50.0);
    let before = paint.preview().count_where(None, is_painted);
    for _ in 0..20 {
        paint.doc.tick();
    }
    let after = paint.preview().count_where(None, is_painted);
    paint.release(50.0, 50.0);
    assert!(after > before, "{before} → {after}");
}
