//! Renders a picture sheet of every shape for visual inspection. Checks
//! nothing. Rows: outline only (1 px), outline (5 px) with fill, fill only,
//! and a Shift-drawn version. Columns follow `ShapeKind::ALL`.
//!
//! Skipped unless `SHAPE_SHEETS=1`; writes `target/shape-sheets/shapes.png`.

mod support;
use paint_wasm::pixels::bitmap::Bitmap;
use support::*;

const CELL: i32 = 72;
const GAP: i32 = 6;

#[test]
fn render_shape_sheet() {
    if std::env::var("SHAPE_SHEETS").as_deref() != Ok("1") {
        eprintln!("Set SHAPE_SHEETS=1 to render the shape sheet");
        return;
    }
    let rows: [(u32, bool, bool, bool); 4] = [
        (1, true, false, false),
        (5, true, true, false),
        (1, false, true, false),
        (2, true, false, true),
    ];
    let kinds = ShapeKind::ALL;
    let width = kinds.len() as i32 * (CELL + GAP) + GAP;
    let height = rows.len() as i32 * (CELL + GAP) + GAP;
    let mut sheet = Bitmap::new(width as u32, height as u32, Rgba([217, 217, 217, 255]));
    for (row, &(pen, outline, fill, shift)) in rows.iter().enumerate() {
        for (column, &kind) in kinds.iter().enumerate() {
            let mut paint = PaintDriver::new(CELL as u32, CELL as u32);
            paint.set_line_thickness(pen);
            paint.set_secondary(Rgba([120, 170, 230, 255]));
            paint.set_outline(outline);
            paint.set_fill(fill);
            paint.select_shape(kind);
            paint.set_shift(shift);
            paint.press(6.0, 10.0);
            paint.drag(65.0, 61.0);
            paint.release(65.0, 61.0);
            paint.commit();
            let (ox, oy) = (
                GAP + column as i32 * (CELL + GAP),
                GAP + row as i32 * (CELL + GAP),
            );
            for y in 0..CELL {
                for x in 0..CELL {
                    sheet.set(ox + x, oy + y, paint.image().pixel(x, y));
                }
            }
        }
    }
    let folder = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../target/shape-sheets");
    std::fs::create_dir_all(&folder).unwrap();
    let path = folder.join("shapes.png");
    std::fs::write(&path, support::png::encode(&sheet)).unwrap();
    eprintln!("wrote {}", path.display());
}
