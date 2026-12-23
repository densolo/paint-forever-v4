//! Drives a document the way the UI does (Swift's `PaintDriver`), so tests
//! describe user actions instead of core internals.
//!
//! Coordinates are top-left pixel coordinates, like the status bar. Undo
//! and redo go through a history that works like the web layer's
//! `history.ts`: every action's commit patches are drained onto the undo
//! stack, and undo / redo apply the stored patch and keep what comes back.

use paint_wasm::document::patch::Patch;
use paint_wasm::document::Document;
use paint_wasm::pixels::bitmap::Bitmap;
use paint_wasm::pixels::color::Rgba;
use paint_wasm::pixels::geom::{Point, Rect, RectF};
use paint_wasm::pixels::ops::Rotation;
use paint_wasm::tools::{BrushStyle, Button, Event, ShapeKind, ShapePaint, ToolId};

use super::brush_cases::{BrushInputMode, BrushStrokeCase};

pub struct PaintDriver {
    pub doc: Document,
    undo: Vec<Patch>,
    redo: Vec<Patch>,
    /// Which color slot a left-click pick fills: 1 (primary) or 2
    /// (secondary), like the ribbon's Color 1 / Color 2 (Swift's
    /// `colorIndex`).
    pub color_slot: u8,
}

impl Default for PaintDriver {
    fn default() -> Self {
        PaintDriver::new(100, 100)
    }
}

impl PaintDriver {
    /// A fresh white document (Swift's `PaintTestCase` uses 100 × 100).
    pub fn new(width: u32, height: u32) -> PaintDriver {
        PaintDriver {
            doc: Document::new(width, height),
            undo: Vec::new(),
            redo: Vec::new(),
            color_slot: 1,
        }
    }

    // --- Settings (what the toolbar sets) -----------------------------------

    pub fn primary(&self) -> Rgba {
        self.doc.settings().primary
    }

    pub fn secondary(&self) -> Rgba {
        self.doc.settings().secondary
    }

    pub fn set_primary(&mut self, color: Rgba) {
        self.doc.set_primary(color);
    }

    pub fn set_secondary(&mut self, color: Rgba) {
        self.doc.set_secondary(color);
    }

    pub fn set_line_thickness(&mut self, value: u32) {
        self.doc.set_line_thickness(value);
    }

    pub fn set_eraser_thickness(&mut self, value: u32) {
        self.doc.set_eraser_thickness(value);
    }

    pub fn set_brush_thickness(&mut self, value: u32) {
        self.doc.set_brush_thickness(value);
    }

    pub fn brush_thickness(&self) -> u32 {
        self.doc.settings().brush_thickness
    }

    pub fn set_transparent_selection(&mut self, on: bool) {
        self.doc.set_transparent_selection(on);
        self.settle();
    }

    // --- Tools (what the toolbar buttons do) ---------------------------------

    /// Selects a tool, committing the previous tool's work.
    pub fn select(&mut self, tool: ToolId) {
        self.doc.set_tool(tool);
        self.settle();
    }

    /// Selects a brush style, like the Brushes menu.
    pub fn select_brush(&mut self, style: BrushStyle) {
        self.doc.set_tool(ToolId::Brush);
        self.doc.set_brush(style);
        self.settle();
    }

    /// Selects a shape in the Shapes gallery (the shape tool).
    pub fn select_shape(&mut self, kind: ShapeKind) {
        self.doc.set_tool(ToolId::Shape);
        self.doc.set_shape(kind);
        self.settle();
    }

    /// The Outline menu: solid or none.
    pub fn set_outline(&mut self, solid: bool) {
        self.doc.set_shape_outline(if solid {
            ShapePaint::Solid
        } else {
            ShapePaint::None
        });
        self.settle();
    }

    /// The Fill menu: solid or none.
    pub fn set_fill(&mut self, solid: bool) {
        self.doc.set_shape_fill(if solid {
            ShapePaint::Solid
        } else {
            ShapePaint::None
        });
        self.settle();
    }

    /// Holds or releases Shift.
    pub fn set_shift(&mut self, on: bool) {
        self.doc.set_shift(on);
    }

    /// Commits whatever the current tool holds (a line, a moved selection),
    /// like picking another tool in the toolbar.
    pub fn commit(&mut self) {
        self.select(ToolId::None);
    }

    // --- Mouse on the canvas --------------------------------------------------

    pub fn press(&mut self, x: f64, y: f64) {
        self.doc.begin_stroke(Point::new(x, y), Button::Primary);
    }

    pub fn right_press(&mut self, x: f64, y: f64) {
        self.doc.begin_stroke(Point::new(x, y), Button::Secondary);
    }

    pub fn drag(&mut self, x: f64, y: f64) {
        self.doc.add_point(Point::new(x, y));
    }

    pub fn release(&mut self, x: f64, y: f64) {
        self.doc.end_stroke(Point::new(x, y));
        self.settle();
    }

    pub fn click(&mut self, x: f64, y: f64) {
        self.press(x, y);
        self.release(x, y);
    }

    pub fn right_click(&mut self, x: f64, y: f64) {
        self.right_press(x, y);
        self.release(x, y);
    }

    /// Presses at the first point, drags through the rest with a point every
    /// 2 px (like a real mouse), and releases at the last one.
    pub fn stroke(&mut self, points: &[(f64, f64)]) {
        let Some(&(fx, fy)) = points.first() else {
            return;
        };
        self.press(fx, fy);
        let mut previous = (fx, fy);
        for &next in &points[1..] {
            let distance = (next.0 - previous.0).hypot(next.1 - previous.1);
            let steps = ((distance / 2.0) as usize).max(1);
            for step in 1..=steps {
                let t = step as f64 / steps as f64;
                self.drag(
                    previous.0 + (next.0 - previous.0) * t,
                    previous.1 + (next.1 - previous.1) * t,
                );
            }
            previous = next;
        }
        let last = points[points.len() - 1];
        self.release(last.0, last.1);
    }

    /// Presses at the first point and drags straight to each of the others,
    /// with no points in between (one long segment per pair of clicks).
    pub fn stroke_through_clicks(&mut self, points: &[(f64, f64)]) {
        let Some(&(fx, fy)) = points.first() else {
            return;
        };
        self.press(fx, fy);
        for &(x, y) in &points[1..] {
            self.drag(x, y);
        }
        let last = points[points.len() - 1];
        self.release(last.0, last.1);
    }

    /// Draws a brush stroke case on a fresh white canvas of the case's size.
    pub fn draw_case(
        &mut self,
        case: &BrushStrokeCase,
        style: BrushStyle,
        thickness: u32,
        mode: BrushInputMode,
    ) {
        let size = BrushStrokeCase::CANVAS_SIZE;
        self.open(Bitmap::new(size, size, Rgba::WHITE));
        self.select_brush(style);
        self.set_brush_thickness(thickness);
        for points in &case.strokes {
            match mode {
                BrushInputMode::Clicks => self.stroke_through_clicks(points),
                BrushInputMode::Drag => self.stroke(points),
            }
        }
    }

    // --- Workspace, files and commands ----------------------------------------

    /// Drags the canvas's bottom-right grip until the image is `w` × `h`.
    pub fn drag_canvas_grip(&mut self, w: u32, h: u32) {
        self.doc.set_canvas_size(w, h);
        self.settle();
    }

    /// Loads an image as the document, like File > Open (a new history).
    pub fn open(&mut self, image: Bitmap) {
        self.doc.load_image(image);
        self.undo.clear();
        self.redo.clear();
        self.settle();
    }

    pub fn select_all(&mut self) {
        self.doc.select_all();
        self.settle();
    }

    pub fn delete_selection(&mut self) {
        self.doc.delete_selection();
        self.settle();
    }

    pub fn crop(&mut self) {
        self.doc.crop();
        self.settle();
    }

    pub fn rotate_right(&mut self) {
        self.rotate(Rotation::Right);
    }

    pub fn rotate_left(&mut self) {
        self.rotate(Rotation::Left);
    }

    pub fn rotate_180(&mut self) {
        self.rotate(Rotation::Half);
    }

    pub fn flip_vertical(&mut self) {
        self.rotate(Rotation::FlipVertical);
    }

    pub fn flip_horizontal(&mut self) {
        self.rotate(Rotation::FlipHorizontal);
    }

    fn rotate(&mut self, kind: Rotation) {
        self.doc.rotate(kind);
        self.settle();
    }

    /// The Resize and Skew dialog's OK button.
    pub fn resize_dialog(&mut self, w: u32, h: u32, horizontal_skew: f64, vertical_skew: f64) {
        let had_selection = self.doc.has_selection();
        self.doc.resize(w, h);
        if !had_selection {
            self.doc.skew(horizontal_skew, vertical_skew);
        }
        self.settle();
    }

    /// Places an image as a floating selection at the top-left corner.
    pub fn paste_image(&mut self, image: Bitmap) {
        self.doc.paste(image, Point::new(0.0, 0.0));
        self.settle();
    }

    /// Places an image as a floating selection with its top-left at `(x, y)`
    /// (a paste into the visible area, or a drop).
    pub fn paste_image_at(&mut self, image: Bitmap, x: f64, y: f64) {
        self.doc.paste(image, Point::new(x, y));
        self.settle();
    }

    /// Blends pixels into the image with their top-left at `(x, y)`, as one
    /// undo step: the text tool's committed text box.
    pub fn stamp(&mut self, x: i32, y: i32, pixels: &Bitmap) {
        let rect = Rect::new(x, y, pixels.width() as i32, pixels.height() as i32)
            .expect("non-empty stamp");
        self.doc
            .stamp(rect, pixels.data())
            .expect("stamp size matches");
        self.settle();
    }

    /// Ctrl+C: what the web layer's `copy` command puts on the clipboard, the
    /// selection's pixels as they look now. It commits nothing, so a floating
    /// (pasted, moved, scaled) selection stays selected.
    pub fn copy_selection(&mut self) -> Option<Bitmap> {
        self.doc.copy_selection()
    }

    pub fn undo(&mut self) {
        self.doc.settle();
        self.record();
        if let Some(patch) = self.undo.pop() {
            let inverse = self.doc.apply_patch(patch).expect("undo patch applies");
            self.redo.push(inverse);
        }
        self.settle();
    }

    pub fn redo(&mut self) {
        self.doc.settle();
        self.record();
        if let Some(patch) = self.redo.pop() {
            let inverse = self.doc.apply_patch(patch).expect("redo patch applies");
            self.undo.push(inverse);
        }
        self.settle();
    }

    pub fn can_undo(&self) -> bool {
        !self.undo.is_empty()
    }

    pub fn can_redo(&self) -> bool {
        !self.redo.is_empty()
    }

    // --- Reading the result ---------------------------------------------------

    /// The committed image.
    pub fn image(&self) -> &Bitmap {
        self.doc.image()
    }

    /// What the canvas shows: the image with the preview blended on top.
    pub fn preview(&self) -> Bitmap {
        let mut out = self.doc.image().clone();
        out.blend_from(self.doc.preview(), out.bounds());
        out
    }

    pub fn image_size(&self) -> (u32, u32) {
        (self.doc.width(), self.doc.height())
    }

    /// The size the status bar shows for the active tool.
    pub fn drawing_size(&self) -> Option<(f64, f64)> {
        self.doc.overlay().size
    }

    pub fn has_selection(&mut self) -> bool {
        self.doc.has_selection()
    }

    /// The grips centered on points (an editable line's ends), as `(x, y)`.
    pub fn handles(&self) -> Vec<(f64, f64)> {
        self.doc
            .overlay()
            .handles
            .iter()
            .map(|p| (p.x, p.y))
            .collect()
    }

    /// The frame of a selection or an editable shape.
    pub fn frame(&self) -> Option<RectF> {
        self.doc.overlay().frame
    }

    pub fn selection_size(&self) -> Option<(f64, f64)> {
        self.doc.overlay().frame.map(|f| (f.w, f.h))
    }

    // --- Helpers ------------------------------------------------------------------

    /// Ends the current user event, as the web layer does after every
    /// action: records commit patches and applies tool events.
    fn settle(&mut self) {
        self.record();
        for event in self.doc.take_events() {
            match event {
                Event::ColorPicked { color, button } => {
                    let to_secondary = button == Button::Secondary || self.color_slot == 2;
                    if to_secondary {
                        self.doc.set_secondary(color);
                    } else {
                        self.doc.set_primary(color);
                    }
                }
            }
        }
    }

    fn record(&mut self) {
        let mut any = false;
        while let Some(patch) = self.doc.take_patch() {
            self.undo.push(patch);
            any = true;
        }
        if any {
            self.redo.clear();
        }
    }
}
