//! Port of `BrushSheetTests.swift`: renders picture sheets of the texture
//! brushes for visual inspection. Checks nothing.
//!
//! Each sheet shows every `BrushStrokeCase` (rows) at every thickness the
//! brush supports (columns), with red dots on the clicks. One sheet per
//! brush and input mode, written to `target/brush-sheets/`.
//!
//! Skipped unless `BRUSH_SHEETS=1`. No text labels (no font renderer
//! here): rows follow `BrushStrokeCase::all()` order, columns the brush's
//! thicknesses from small to large.

mod support;
use paint_wasm::pixels::bitmap::Bitmap;
use paint_wasm::pixels::geom::Rect as CoreRect;
use support::*;

const GAP: i32 = 4;

#[test]
fn render_brush_sheets() {
    if std::env::var("BRUSH_SHEETS").as_deref() != Ok("1") {
        eprintln!("Set BRUSH_SHEETS=1 to render the brush sheets");
        return;
    }
    let folder = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../target/brush-sheets");
    std::fs::create_dir_all(&folder).unwrap();
    for style in [
        BrushStyle::Crayon,
        BrushStyle::NaturalPencil,
        BrushStyle::Oil,
        BrushStyle::Brush,
        BrushStyle::Marker,
    ] {
        for mode in BrushInputMode::ALL {
            let sheet = render_sheet(style, mode);
            let path = folder.join(format!("{style:?}-{}.png", mode.name()).to_lowercase());
            std::fs::write(&path, support::png::encode(&sheet)).unwrap();
            eprintln!("wrote {}", path.display());
        }
    }
}

fn render_sheet(style: BrushStyle, mode: BrushInputMode) -> Bitmap {
    let cases = BrushStrokeCase::all();
    let thicknesses = style.thicknesses();
    let cell = BrushStrokeCase::CANVAS_SIZE as i32;
    let width = thicknesses.len() as i32 * (cell + GAP) + GAP;
    let height = cases.len() as i32 * (cell + GAP) + GAP;
    let mut sheet = Bitmap::new(width as u32, height as u32, Rgba([217, 217, 217, 255]));
    let mut paint = PaintDriver::default();
    for (row, case) in cases.iter().enumerate() {
        for (column, &thickness) in thicknesses.iter().enumerate() {
            paint.draw_case(case, style, thickness, mode);
            let (ox, oy) = (
                GAP + column as i32 * (cell + GAP),
                GAP + row as i32 * (cell + GAP),
            );
            let image = paint.image();
            for y in 0..cell {
                for x in 0..cell {
                    sheet.set(ox + x, oy + y, image.pixel(x, y));
                }
            }
            for &(px, py) in case.strokes.iter().flatten() {
                let dot = CoreRect::new(ox + px as i32 - 2, oy + py as i32 - 2, 4, 4).unwrap();
                sheet.fill_rect(dot, RED);
            }
        }
    }
    sheet
}
