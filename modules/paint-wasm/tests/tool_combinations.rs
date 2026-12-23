//! Port of `Scenarios/ToolCombinationTests.swift`: workflows that combine
//! several tools. Zoom lives in the web layer and doesn't change image
//! coordinates, so `testDrawWhileZoomedIn` is covered by `zoom.test.ts`.
//! Text is rasterized in the web layer; here a stamped bitmap stands in
//! for the rendered text.

#[macro_use]
mod support;
use paint_wasm::pixels::geom::Rect as CoreRect;
use support::*;

#[test]
fn outline_with_pencil_then_fill_inside() {
    let mut paint = PaintDriver::default();
    paint.set_line_thickness(3);
    paint.select(ToolId::Pencil);
    paint.stroke(&[
        (20.0, 20.0),
        (80.0, 20.0),
        (80.0, 80.0),
        (20.0, 80.0),
        (20.0, 20.0),
    ]);

    paint.set_primary(RED);
    paint.select(ToolId::Fill);
    paint.click(50.0, 50.0);

    assert_pixel!(paint.image(), 50, 50, RED);
    assert_pixel!(paint.image(), 50, 20, BLACK, "outline stays");
    assert_pixel!(paint.image(), 10, 10, WHITE, "outside stays");
}

#[test]
fn pick_color_from_image_then_draw_with_it() {
    let mut paint = PaintDriver::default();
    paint.open(make_image(100, 100, WHITE, &[((0, 0, 20, 100), BLUE)]));
    paint.select(ToolId::Picker);
    paint.click(10.0, 10.0);

    paint.set_line_thickness(4);
    paint.select(ToolId::Pencil);
    paint.stroke(&[(30.0, 60.0), (90.0, 60.0)]);

    assert_pixel!(paint.image(), 60, 60, BLUE);
}

#[test]
fn draw_then_erase_across() {
    let mut paint = PaintDriver::default();
    paint.set_line_thickness(6);
    paint.select(ToolId::Pencil);
    paint.stroke(&[(10.0, 50.0), (90.0, 50.0)]);

    paint.set_eraser_thickness(10);
    paint.select(ToolId::Eraser);
    paint.stroke(&[(50.0, 30.0), (50.0, 70.0)]);

    assert_pixel!(paint.image(), 50, 50, WHITE, "erased");
    assert_pixel!(paint.image(), 20, 50, BLACK);
    assert_pixel!(paint.image(), 80, 50, BLACK);
}

#[test]
fn line_commits_when_switching_to_pencil() {
    let mut paint = PaintDriver::default();
    paint.set_line_thickness(3);
    paint.select(ToolId::Line);
    paint.stroke(&[(10.0, 20.0), (90.0, 20.0)]);

    paint.select(ToolId::Pencil);
    paint.stroke(&[(10.0, 80.0), (90.0, 80.0)]);

    assert_pixel!(
        paint.image(),
        50,
        20,
        BLACK,
        "line committed by the tool switch"
    );
    assert_pixel!(paint.image(), 50, 80, BLACK);
}

#[test]
fn undo_across_different_tools() {
    let mut paint = PaintDriver::default();
    paint.set_line_thickness(3);
    paint.select(ToolId::Pencil);
    paint.stroke(&[(10.0, 10.0), (90.0, 10.0)]); // 1
    paint.select(ToolId::Line);
    paint.stroke(&[(10.0, 30.0), (90.0, 30.0)]);
    paint.select(ToolId::Eraser); // 2: commits the line
    paint.stroke(&[(50.0, 5.0), (50.0, 15.0)]); // 3
    paint.set_primary(RED);
    paint.select(ToolId::Fill);
    paint.click(50.0, 90.0); // 4

    paint.undo();
    assert_eq!(paint.image().count_of(RED), 0, "fill undone");
    paint.undo();
    assert_pixel!(paint.image(), 50, 10, BLACK, "erase undone");
    paint.undo();
    assert_pixel!(paint.image(), 50, 30, WHITE, "line undone");
    paint.undo();
    assert_blank!(paint.image());
}

#[test]
fn draw_select_move_then_undo_move() {
    let mut paint = PaintDriver::default();
    paint.set_line_thickness(6);
    paint.select(ToolId::Pencil);
    paint.stroke(&[(15.0, 20.0), (25.0, 20.0)]);

    paint.select(ToolId::RectSelect);
    paint.stroke(&[(5.0, 5.0), (35.0, 35.0)]);
    paint.stroke(&[(20.0, 20.0), (70.0, 70.0)]);
    paint.commit();
    assert_pixel!(paint.image(), 70, 70, BLACK);

    paint.undo();
    assert_pixel!(paint.image(), 20, 20, BLACK, "drawing is back in place");
    assert_pixel!(paint.image(), 70, 70, WHITE);
}

#[test]
fn select_all_delete_then_undo() {
    let mut paint = PaintDriver::default();
    paint.set_line_thickness(5);
    paint.select(ToolId::Pencil);
    paint.stroke(&[(10.0, 50.0), (90.0, 50.0)]);

    paint.select_all();
    paint.delete_selection();
    assert_blank!(paint.image());

    paint.undo();
    assert_pixel!(paint.image(), 50, 50, BLACK);
}

#[test]
fn draw_resize_canvas_then_undo() {
    let mut paint = PaintDriver::default();
    paint.set_line_thickness(5);
    paint.select(ToolId::Pencil);
    paint.stroke(&[(10.0, 50.0), (90.0, 50.0)]);

    paint.drag_canvas_grip(60, 60);
    assert_eq!(paint.image_size(), (60, 60));

    paint.undo();
    assert_eq!(paint.image_size(), (100, 100));
    assert_pixel!(paint.image(), 80, 50, BLACK, "the cropped part is restored");
}

#[test]
fn crop_then_draw() {
    let mut paint = PaintDriver::default();
    paint.select(ToolId::RectSelect);
    paint.stroke(&[(0.0, 0.0), (50.0, 40.0)]);
    paint.crop();
    assert_eq!(paint.image_size(), (50, 40));

    paint.set_line_thickness(3);
    paint.select(ToolId::Pencil);
    paint.stroke(&[(5.0, 20.0), (45.0, 20.0)]);

    assert_rect!(paint.image().painted_bounds(), (5, 19, 40, 3));
}

#[test]
fn rotate_then_draw_uses_new_orientation() {
    let mut paint = PaintDriver::default();
    paint.open(make_image(100, 60, WHITE, &[]));
    paint.rotate_right();

    paint.set_line_thickness(3);
    paint.select(ToolId::Pencil);
    paint.stroke(&[(30.0, 10.0), (30.0, 90.0)]);

    assert_eq!(paint.image_size(), (60, 100));
    assert_rect!(paint.image().painted_bounds(), (29, 10, 3, 80));
}

#[test]
fn paste_move_and_draw_over_it() {
    let mut paint = PaintDriver::default();
    paint.paste_image(make_image(30, 30, BLUE, &[]));
    paint.stroke(&[(15.0, 15.0), (65.0, 65.0)]);

    paint.set_line_thickness(3);
    paint.select(ToolId::Pencil); // commits the paste
    paint.stroke(&[(50.0, 65.0), (80.0, 65.0)]);

    assert_pixel!(paint.image(), 55, 55, BLUE);
    assert_pixel!(paint.image(), 65, 65, BLACK, "pencil over the pasted image");
    assert_pixel!(paint.image(), 15, 15, WHITE);
}

#[test]
fn stamped_text_then_pencil_on_top() {
    let mut paint = PaintDriver::default();
    // Stand-in for rendered text: dark "ink" on a transparent box.
    let mut text = paint_wasm::pixels::bitmap::Bitmap::new(80, 40, CLEAR);
    text.fill_rect(CoreRect::new(5, 10, 60, 12).unwrap(), BLACK);
    paint
        .doc
        .stamp(CoreRect::new(10, 10, 80, 40).unwrap(), text.data())
        .unwrap();

    paint.set_line_thickness(3);
    paint.select(ToolId::Pencil);
    paint.stroke(&[(10.0, 80.0), (90.0, 80.0)]);

    let ink = paint
        .image()
        .count_where(Some(CoreRect::new(10, 10, 80, 40).unwrap()), |c| {
            is_close(c, BLACK, 120)
        });
    assert!(ink > 0, "text was committed");
    assert_pixel!(paint.image(), 50, 80, BLACK);
    assert_pixel!(
        paint.image(),
        12,
        12,
        WHITE,
        "the transparent part of the box doesn't cover the image"
    );
}
