//! Drawing with the transparent color clears the picture (beyond MS Paint
//! and the Swift app, whose images are opaque).
//! `_docs/plans/2026-12-22-transparency.md`.
#[allow(unused_macros)]
#[macro_use]
mod support;

use paint_wasm::pixels::bitmap::Bitmap;
use paint_wasm::pixels::color::Rgba;
use paint_wasm::pixels::geom::Rect;
use paint_wasm::tools::{BrushStyle, ShapeKind, ToolId};
use support::PaintDriver;

const CLEAR: Rgba = Rgba::TRANSPARENT;
const RED: Rgba = Rgba([255, 0, 0, 255]);

fn at(paint: &PaintDriver, x: i32, y: i32) -> Rgba {
    paint.doc.image().get(x, y).unwrap()
}

#[test]
fn the_eraser_clears_and_undo_brings_the_pixels_back() {
    let mut paint = PaintDriver::default();
    let before = paint.doc.image().clone();
    paint.set_secondary(CLEAR);
    paint.select(ToolId::Eraser);
    paint.stroke(&[(20.0, 20.0), (60.0, 20.0)]);
    assert_eq!(at(&paint, 40, 20), CLEAR);
    assert_eq!(at(&paint, 40, 40), Rgba::WHITE);
    let after = paint.doc.image().clone();
    paint.undo();
    assert_eq!(paint.doc.image(), &before, "one stroke is one step");
    paint.redo();
    assert_eq!(paint.doc.image(), &after);
}

#[test]
fn the_hole_shows_during_the_stroke_and_goes_with_a_cancel() {
    let mut paint = PaintDriver::default();
    let all = Rect::new(0, 0, 100, 100).unwrap();
    assert!(paint.doc.cut_image(all).is_none());
    paint.set_secondary(CLEAR);
    paint.select(ToolId::Eraser);
    paint.press(20.0, 20.0);
    let shown = paint.doc.cut_image(all).expect("something is cut");
    assert_eq!(shown.get(20, 20), Some(CLEAR));
    assert_eq!(shown.get(50, 50), Some(Rgba::WHITE));
    assert_eq!(at(&paint, 20, 20), Rgba::WHITE, "not committed yet");
    paint.doc.cancel();
    assert!(paint.doc.cut_image(all).is_none());
    paint.commit();
    assert_eq!(at(&paint, 20, 20), Rgba::WHITE);
}

#[test]
fn every_drawing_tool_clears() {
    for tool in [ToolId::Pencil, ToolId::Line] {
        let mut paint = PaintDriver::default();
        paint.set_primary(CLEAR);
        paint.select(tool);
        paint.stroke(&[(20.0, 20.0), (60.0, 20.0)]);
        paint.commit();
        assert_eq!(at(&paint, 40, 20), CLEAR, "{tool:?}");
        assert_eq!(at(&paint, 40, 22), Rgba::WHITE, "{tool:?}");
    }
}

#[test]
fn a_brush_clears_as_much_as_it_would_paint() {
    for style in BrushStyle::ALL {
        let draw = |color: Rgba| {
            let mut paint = PaintDriver::default();
            paint.open(Bitmap::new(100, 100, RED));
            paint.set_primary(color);
            paint.select_brush(style);
            paint.stroke(&[(20.0, 50.0), (80.0, 50.0)]);
            paint
        };
        let (painted, cleared) = (draw(Rgba::BLACK), draw(CLEAR));
        let mut touched = 0;
        for y in 0..100 {
            for x in 0..100 {
                // Black over red leaves as much red as clearing leaves alpha.
                let red = at(&painted, x, y).0[0] as i32;
                let c = at(&cleared, x, y);
                assert!((red - c.alpha() as i32).abs() <= 1, "{style:?} {x},{y}");
                assert!(c == CLEAR || (c.0[0], c.0[1]) == (255, 0), "{style:?}");
                touched += (c.alpha() < 255) as i32;
            }
        }
        assert!(touched > 50, "{style:?}");
    }
}

#[test]
fn fill_clears_an_area_and_fills_a_cleared_one() {
    let mut paint = PaintDriver::default();
    // Fully transparent pixels of a file may differ underneath.
    let mut image = Bitmap::new(100, 100, Rgba([255, 255, 255, 0]));
    image.fill_rect(Rect::new(0, 0, 50, 100).unwrap(), CLEAR);
    paint.open(image);
    paint.set_primary(CLEAR);
    paint.select(ToolId::Fill);
    paint.click(10.0, 10.0);
    assert!(!paint.can_undo(), "already transparent");
    paint.set_primary(RED);
    paint.click(10.0, 10.0);
    assert_eq!((at(&paint, 10, 10), at(&paint, 90, 90)), (RED, RED));
    paint.set_primary(CLEAR);
    paint.click(10.0, 10.0);
    assert_eq!((at(&paint, 10, 10), at(&paint, 90, 90)), (CLEAR, CLEAR));
}

#[test]
fn a_shape_clears_with_its_outline_or_its_fill() {
    for (outline, fill) in [(RED, CLEAR), (CLEAR, RED)] {
        let mut paint = PaintDriver::default();
        paint.set_primary(outline);
        paint.set_secondary(fill);
        paint.set_line_thickness(5);
        paint.select_shape(ShapeKind::Rectangle);
        paint.set_fill(true);
        paint.stroke(&[(20.0, 20.0), (60.0, 60.0)]);
        paint.commit();
        assert_eq!(at(&paint, 21, 40), outline);
        assert_eq!(at(&paint, 40, 40), fill);
        assert_eq!(at(&paint, 80, 40), Rgba::WHITE);
    }
}

#[test]
fn a_moved_selection_leaves_a_hole_and_covers_with_its_pixels() {
    let mut paint = PaintDriver::default();
    let mut image = Bitmap::new(100, 100, Rgba::WHITE);
    image.fill_rect(Rect::new(10, 10, 20, 20).unwrap(), RED);
    paint.open(image);
    paint.set_secondary(CLEAR);
    paint.select(ToolId::RectSelect);
    paint.stroke(&[(10.0, 10.0), (30.0, 30.0)]);
    paint.stroke(&[(20.0, 20.0), (30.0, 20.0)]);
    paint.commit();
    assert_eq!(at(&paint, 15, 20), CLEAR);
    assert_eq!(at(&paint, 25, 20), RED, "in the old and the new place");
    assert_eq!(at(&paint, 35, 20), RED);
    paint.undo();
    assert_eq!(at(&paint, 15, 20), RED);
}

#[test]
fn deleting_and_growing_leave_transparent_area() {
    let mut paint = PaintDriver::default();
    paint.set_secondary(CLEAR);
    paint.select(ToolId::RectSelect);
    paint.stroke(&[(10.0, 10.0), (30.0, 30.0)]);
    paint.delete_selection();
    assert_eq!(at(&paint, 20, 20), CLEAR);
    paint.doc.set_canvas_size(120, 100);
    assert_eq!(at(&paint, 110, 50), CLEAR);
    assert_eq!(at(&paint, 90, 50), Rgba::WHITE);
    paint.doc.skew(20.0, 0.0);
    assert_eq!(at(&paint, 0, 0), CLEAR);
    // Any other Color 2 grows white, as before.
    paint.set_secondary(RED);
    let w = paint.doc.width();
    paint.doc.set_canvas_size(w + 10, 100);
    assert_eq!(at(&paint, w as i32 + 5, 50), Rgba::WHITE);
}

#[test]
fn the_picker_reads_transparent_and_drops_partial_opacity() {
    let mut paint = PaintDriver::default();
    let mut image = Bitmap::new(100, 100, Rgba([9, 9, 9, 0]));
    image.fill_rect(Rect::new(0, 0, 50, 100).unwrap(), Rgba([1, 2, 3, 100]));
    paint.open(image);
    paint.select(ToolId::Picker);
    paint.click(80.0, 50.0);
    assert_eq!(paint.primary(), CLEAR);
    paint.click(20.0, 50.0);
    assert_eq!(paint.primary(), Rgba([1, 2, 3, 255]));
}
