//! Unit tests for `document/mod.rs`, a child module of it (private items are visible).

use super::patch::PatchError;
use super::*;
use crate::pixels::geom::Point;
use crate::pixels::raster::hard_segment;
use crate::tools::paint;
use crate::tools::{Button, Outcome};

const RED: Rgba = Rgba([255, 0, 0, 255]);

fn p(x: f64, y: f64) -> Point {
    Point::new(x, y)
}

fn doc() -> Document {
    let mut d = Document::new(40, 30);
    d.set_line_thickness(4);
    d
}

/// A full gesture through the given points with the primary button.
fn stroke(d: &mut Document, points: &[(f64, f64)]) {
    let (first, rest) = points.split_first().unwrap();
    d.begin_stroke(p(first.0, first.1), Button::Primary);
    for &(x, y) in rest {
        d.add_point(p(x, y));
    }
    let last = points.last().unwrap();
    d.end_stroke(p(last.0, last.1));
}

fn drain(d: &mut Document) -> Vec<Patch> {
    std::iter::from_fn(|| d.take_patch()).collect()
}

/// A minimal stand-in for the web layer's history: undo and redo stacks.
#[derive(Default)]
struct Stacks {
    undo: Vec<Patch>,
    redo: Vec<Patch>,
}

impl Stacks {
    fn record(&mut self, d: &mut Document) {
        let patches = drain(d);
        if !patches.is_empty() {
            self.redo.clear();
        }
        self.undo.extend(patches);
    }

    fn undo(&mut self, d: &mut Document) -> bool {
        d.settle();
        self.record(d);
        let Some(patch) = self.undo.pop() else {
            return false;
        };
        self.redo.push(d.apply_patch(patch).unwrap());
        true
    }

    fn redo(&mut self, d: &mut Document) -> bool {
        d.settle();
        self.record(d);
        let Some(patch) = self.redo.pop() else {
            return false;
        };
        self.undo.push(d.apply_patch(patch).unwrap());
        true
    }
}

/// A tool that keeps its drawing between gestures (like a future selection):
/// it paints a dab on pointer down and returns `Outcome::Keep`.
#[derive(Default)]
struct KeepTool {
    drawing: bool,
}

impl Tool for KeepTool {
    fn pointer_down(&mut self, ctx: &mut ToolContext, p: Point, button: Button) {
        let color = ctx.settings.color(button);
        paint(ctx.preview, color, |plot| hard_segment(p, p, 4, plot));
        self.drawing = true;
    }
    fn pointer_move(&mut self, _ctx: &mut ToolContext, _p: Point) {}
    fn pointer_up(&mut self, _ctx: &mut ToolContext, _p: Point) -> Outcome {
        Outcome::Keep
    }
    fn has_drawing(&self) -> bool {
        self.drawing
    }
    fn clean(&mut self) {
        self.drawing = false;
    }
}

#[test]
fn stroke_stays_in_preview_until_end() {
    let mut d = doc();
    d.begin_stroke(p(10.0, 10.0), Button::Primary);
    d.add_point(p(20.0, 10.0));
    assert!(d.in_gesture());
    assert_eq!(d.image().get(10, 10), Some(Rgba::WHITE));
    assert_eq!(d.preview().get(10, 10), Some(Rgba::BLACK));
    assert!(d.take_patch().is_none());

    d.end_stroke(p(20.0, 10.0));
    assert!(!d.in_gesture());
    assert_eq!(d.image().get(10, 10), Some(Rgba::BLACK));
    assert_eq!(d.image().get(20, 10), Some(Rgba::BLACK));
    assert_eq!(d.preview().get(10, 10), Some(Rgba::TRANSPARENT));
}

#[test]
fn cancel_leaves_image_untouched_and_records_nothing() {
    let mut d = doc();
    let blank = d.image().clone();
    d.begin_stroke(p(10.0, 10.0), Button::Primary);
    d.add_point(p(12.0, 12.0));
    d.cancel();
    assert_eq!(d.image(), &blank);
    assert_eq!(d.preview().get(10, 10), Some(Rgba::TRANSPARENT));
    assert!(d.take_patch().is_none());
    // Points after a cancel are ignored until the next begin.
    d.add_point(p(30.0, 20.0));
    d.end_stroke(p(30.0, 20.0));
    assert_eq!(d.image(), &blank);
    assert!(d.take_patch().is_none());
}

#[test]
fn one_stroke_is_one_patch_holding_the_old_pixels() {
    let mut d = doc();
    let blank = d.image().clone();
    stroke(&mut d, &[(5.0, 5.0), (10.0, 5.0), (15.0, 5.0)]);
    let patches = drain(&mut d);
    assert_eq!(patches.len(), 1);
    let patch = &patches[0];
    assert_eq!(patch.rect, Rect::new(3, 3, 14, 4).unwrap());
    assert_eq!(patch.pixels, blank.copy_rect(patch.rect));
}

#[test]
fn applying_a_patch_restores_exact_pixels_and_returns_the_inverse() {
    let mut d = doc();
    let blank = d.image().clone();
    stroke(&mut d, &[(5.0, 5.0), (15.0, 5.0)]);
    let painted = d.image().clone();
    let patch = d.take_patch().unwrap();

    let inverse = d.apply_patch(patch.clone()).unwrap();
    assert_eq!(d.image(), &blank);
    assert_eq!(inverse.rect, patch.rect);
    assert_eq!(inverse.pixels, painted.copy_rect(patch.rect));

    let again = d.apply_patch(inverse).unwrap();
    assert_eq!(d.image(), &painted);
    assert_eq!(again, patch);
}

#[test]
fn undo_and_redo_through_patches() {
    let mut d = doc();
    let mut h = Stacks::default();
    let blank = d.image().clone();
    stroke(&mut d, &[(5.0, 5.0)]);
    h.record(&mut d);
    let after_first = d.image().clone();
    stroke(&mut d, &[(5.0, 20.0), (15.0, 20.0)]);
    h.record(&mut d);
    let after_second = d.image().clone();

    assert!(h.undo(&mut d));
    assert_eq!(d.image(), &after_first);
    assert!(h.undo(&mut d));
    assert_eq!(d.image(), &blank);
    assert!(!h.undo(&mut d));
    assert!(h.redo(&mut d));
    assert!(h.redo(&mut d));
    assert_eq!(d.image(), &after_second);
}

#[test]
fn applying_a_patch_during_a_gesture_cancels_it() {
    let mut d = doc();
    stroke(&mut d, &[(5.0, 5.0)]);
    let patch = d.take_patch().unwrap();
    d.begin_stroke(p(20.0, 20.0), Button::Primary);
    d.apply_patch(patch).unwrap();
    assert_eq!(d.image().get(5, 5), Some(Rgba::WHITE));
    assert_eq!(d.preview().get(20, 20), Some(Rgba::TRANSPARENT));
    assert!(
        d.take_patch().is_none(),
        "the cancelled gesture records nothing"
    );
    // A late pointer-up does not commit the cancelled gesture.
    d.end_stroke(p(20.0, 20.0));
    assert_eq!(d.image().get(20, 20), Some(Rgba::WHITE));
}

#[test]
fn settle_and_tool_switch_commit_pending_work() {
    let mut d = doc();
    d.set_tool_instance(Box::new(KeepTool::default()));
    stroke(&mut d, &[(10.0, 10.0)]);
    // Kept: still in the preview, nothing committed.
    assert_eq!(d.image().get(10, 10), Some(Rgba::WHITE));
    assert!(d.take_patch().is_none());

    d.settle();
    assert_eq!(d.image().get(10, 10), Some(Rgba::BLACK));
    assert_eq!(drain(&mut d).len(), 1);

    // Switching tools commits too (Swift's switchInstrument).
    stroke(&mut d, &[(30.0, 20.0)]);
    d.set_tool(ToolId::Fill);
    assert_eq!(d.image().get(30, 20), Some(Rgba::BLACK));
    assert_eq!(drain(&mut d).len(), 1);
}

#[test]
fn undo_commits_pending_work_first_and_removes_it() {
    let mut d = doc();
    let mut h = Stacks::default();
    d.set_tool_instance(Box::new(KeepTool::default()));
    stroke(&mut d, &[(10.0, 10.0)]);
    assert!(
        h.undo(&mut d),
        "the pending drawing is committed, then undone"
    );
    assert_eq!(d.image().get(10, 10), Some(Rgba::WHITE));
    assert!(h.redo(&mut d));
    assert_eq!(d.image().get(10, 10), Some(Rgba::BLACK));
}

#[test]
fn set_tool_mid_gesture_drops_it() {
    let mut d = doc();
    d.begin_stroke(p(10.0, 10.0), Button::Primary);
    d.set_tool(ToolId::Fill);
    assert_eq!(d.image().get(10, 10), Some(Rgba::WHITE));
    assert_eq!(d.tool_id(), ToolId::Fill);
    assert!(d.take_patch().is_none());
}

#[test]
fn secondary_button_uses_secondary_color() {
    let mut d = doc();
    d.set_secondary(RED);
    d.begin_stroke(p(10.0, 10.0), Button::Secondary);
    d.end_stroke(p(10.0, 10.0));
    assert_eq!(d.image().get(10, 10), Some(RED));
}

#[test]
fn fill_is_one_patch_and_same_color_adds_none() {
    let mut d = doc();
    stroke(&mut d, &[(20.0, 15.0)]);
    drain(&mut d);
    d.set_tool(ToolId::Fill);
    d.set_primary(RED);
    stroke(&mut d, &[(1.0, 1.0)]);
    assert_eq!(d.image().get(0, 0), Some(RED));
    assert_eq!(d.image().get(39, 29), Some(RED));
    assert_eq!(
        d.image().get(20, 15),
        Some(Rgba::BLACK),
        "the dab is a wall"
    );
    assert_eq!(drain(&mut d).len(), 1);

    // Filling red on red changes nothing and records nothing.
    let before = d.version();
    stroke(&mut d, &[(1.0, 1.0)]);
    assert_eq!(d.version(), before);
    assert!(d.take_patch().is_none());
}

#[test]
fn patch_holds_only_the_stroke_area() {
    let mut d = Document::new(1000, 1000);
    d.set_line_thickness(4);
    stroke(&mut d, &[(500.0, 500.0)]);
    assert_eq!(d.take_patch().unwrap().pixels.len(), 4 * 4 * 4);
}

#[test]
fn invalid_patches_are_rejected() {
    let mut d = doc();
    let outside = Patch::region(Rect::new(38, 0, 4, 4).unwrap(), vec![0; 4 * 4 * 4]);
    assert_eq!(d.apply_patch(outside), Err(PatchError::OutOfBounds));
    let short = Patch::region(Rect::new(0, 0, 4, 4).unwrap(), vec![0; 10]);
    assert_eq!(d.apply_patch(short.clone()), Err(PatchError::WrongSize));
    assert_eq!(d.write_image(&short), Err(PatchError::WrongSize));
    assert_eq!(d.image(), Document::new(40, 30).image());
}

#[test]
fn write_image_restores_pixels_without_a_patch() {
    let mut d = doc();
    let rect = Rect::new(2, 3, 2, 2).unwrap();
    let pixels = RED.0.repeat(4);
    d.write_image(&Patch::region(rect, pixels)).unwrap();
    assert_eq!(d.image().get(3, 4), Some(RED));
    assert!(d.take_patch().is_none());
    assert_eq!(
        d.take_image_changes(),
        None,
        "restored pixels are already saved"
    );
    assert_eq!(d.take_dirty(), Some(rect), "but they are redrawn");
}

#[test]
fn image_changes_track_commits_and_patches() {
    let mut d = doc();
    assert_eq!(d.take_image_changes(), None);
    stroke(&mut d, &[(10.0, 10.0)]);
    assert_eq!(d.take_image_changes(), Rect::new(8, 8, 4, 4));
    assert_eq!(d.take_image_changes(), None);

    let patch = d.take_patch().unwrap();
    d.apply_patch(patch).unwrap();
    assert_eq!(d.take_image_changes(), Rect::new(8, 8, 4, 4));

    // A gesture in progress is not an image change.
    d.begin_stroke(p(30.0, 20.0), Button::Primary);
    assert_eq!(d.take_image_changes(), None);
}

#[test]
fn version_and_dirty_track_visible_changes() {
    let mut d = doc();
    assert_eq!(d.take_dirty(), None);
    let v0 = d.version();

    d.set_primary(RED);
    d.set_line_thickness(2);
    assert_eq!(d.version(), v0, "settings are not visible changes");

    d.begin_stroke(p(10.0, 10.0), Button::Primary);
    assert!(d.version() > v0);
    assert_eq!(d.take_dirty(), Rect::new(9, 9, 2, 2));
    assert_eq!(d.take_dirty(), None);

    let v1 = d.version();
    d.add_point(p(30.0, 20.0));
    assert!(d.version() > v1);
    // The pencil joins the points: the whole segment is new.
    assert_eq!(d.take_dirty(), Rect::new(9, 9, 22, 12));

    d.end_stroke(p(30.0, 20.0));
    // The commit touches the whole stroke: image and cleared preview.
    assert_eq!(d.take_dirty(), Rect::new(9, 9, 22, 12));

    let v2 = d.version();
    let patch = d.take_patch().unwrap();
    d.apply_patch(patch).unwrap();
    assert!(d.version() > v2);
    assert_eq!(d.take_dirty(), Rect::new(9, 9, 22, 12));

    let v3 = d.version();
    d.end_stroke(p(1.0, 1.0)); // no gesture: nothing happens
    d.settle(); // nothing pending: nothing happens
    assert_eq!(d.version(), v3);
    assert_eq!(d.take_dirty(), None);
}

#[test]
fn whole_image_patches_restore_the_size() {
    let mut d = doc();
    let mut stacks = Stacks::default();
    stroke(&mut d, &[(5.0, 5.0)]);
    stacks.record(&mut d);
    d.set_canvas_size(60, 10);
    stacks.record(&mut d);
    assert_eq!((d.width(), d.height()), (60, 10));
    assert_eq!(d.preview().width(), 60, "the preview follows the size");

    assert!(stacks.undo(&mut d));
    assert_eq!((d.width(), d.height()), (40, 30));
    assert_eq!(d.image().get(5, 5), Some(Rgba::BLACK));
    assert!(stacks.redo(&mut d));
    assert_eq!((d.width(), d.height()), (60, 10));
    assert_eq!(
        d.take_image_changes(),
        Rect::new(0, 0, 60, 10),
        "a size change saves everything"
    );
}

#[test]
fn a_press_where_the_tool_resets_commits_the_pending_line() {
    let mut d = doc();
    d.set_tool(ToolId::Line);
    stroke(&mut d, &[(5.0, 5.0), (30.0, 5.0)]);
    assert!(d.take_patch().is_none(), "the line waits");
    stroke(&mut d, &[(5.0, 20.0), (30.0, 20.0)]);
    assert!(
        d.take_patch().is_some(),
        "the next press commits the first line"
    );
    assert_eq!(d.image().get(15, 5), Some(Rgba::BLACK));
}

#[test]
fn stamp_blends_pixels_as_one_step() {
    let mut d = doc();
    let rect = Rect::new(38, 28, 4, 4).unwrap(); // partly outside
    d.stamp(rect, &RED.0.repeat(16)).unwrap();
    assert_eq!(d.image().get(39, 29), Some(RED));
    let patch = d.take_patch().unwrap();
    assert_eq!(patch.rect, Rect::new(38, 28, 2, 2).unwrap());
}

#[test]
fn picked_colors_are_events_not_pixels() {
    let mut d = doc();
    d.stamp(Rect::new(0, 0, 2, 2).unwrap(), &RED.0.repeat(4))
        .unwrap();
    drain(&mut d);
    d.set_tool(ToolId::Picker);
    d.begin_stroke(p(1.0, 1.0), Button::Secondary);
    d.end_stroke(p(1.0, 1.0));
    assert_eq!(
        d.take_events(),
        vec![Event::ColorPicked {
            color: RED,
            button: Button::Secondary
        }]
    );
    assert!(d.take_patch().is_none());
}

#[test]
fn dragging_a_selection_redraws_the_image_only_when_it_commits() {
    let mut d = Document::new(100, 100);
    d.take_image_dirty();
    d.paste(Bitmap::new(20, 10, Rgba::BLACK), p(0.0, 0.0));
    d.begin_stroke(p(10.0, 5.0), Button::Primary);
    d.add_point(p(40.0, 35.0));
    d.end_stroke(p(40.0, 35.0));
    assert!(d.take_dirty().is_some(), "the preview changed");
    assert_eq!(d.take_image_dirty(), None);

    d.settle();
    assert_eq!(d.take_image_dirty(), Rect::new(30, 30, 20, 10));
}
