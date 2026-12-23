use super::*;
use crate::pixels::bitmap::Bitmap;
use crate::pixels::color::Rgba;
use crate::pixels::layer::Layer;

/// The pixels a shape's paths fill in a `w` × `h` box.
fn filled(kind: ShapeKind, w: u32, h: u32) -> Vec<bool> {
    let mut out = vec![false; (w * h) as usize];
    for path in kind.shape().paths(RectF::new(0.0, 0.0, w as f64, h as f64)) {
        fill_polygon(&path, &mut |x, y| {
            if x >= 0 && y >= 0 && (x as u32) < w && (y as u32) < h {
                out[(y as u32 * w + x as u32) as usize] = true;
            }
        });
    }
    out
}

#[test]
fn every_path_stays_inside_its_box() {
    let r = RectF::new(3.0, 5.0, 61.0, 37.0);
    for kind in ShapeKind::ALL {
        let paths = kind.shape().paths(r);
        assert!(!paths.is_empty(), "{kind:?}");
        for path in paths {
            assert!(path.len() >= 3, "{kind:?}: {} points", path.len());
            for p in path {
                assert!(
                    p.x >= r.x - 1e-9
                        && p.x <= r.right() + 1e-9
                        && p.y >= r.y - 1e-9
                        && p.y <= r.bottom() + 1e-9,
                    "{kind:?}: {p:?} outside {r:?}"
                );
            }
        }
    }
}

#[test]
fn every_shape_covers_a_sensible_share_of_its_box() {
    for kind in ShapeKind::ALL {
        let px = filled(kind, 120, 90);
        let share = px.iter().filter(|&&b| b).count() as f64 / px.len() as f64;
        // The four-point star is the thinnest, at about a quarter.
        assert!((0.2..=1.0).contains(&share), "{kind:?}: {share:.2}");
    }
    let share = |kind| {
        let px = filled(kind, 120, 90);
        px.iter().filter(|&&b| b).count() as f64 / px.len() as f64
    };
    assert_eq!(share(ShapeKind::Rectangle), 1.0);
    assert!((share(ShapeKind::Oval) - std::f64::consts::FRAC_PI_4).abs() < 0.02);
    assert!((share(ShapeKind::Diamond) - 0.5).abs() < 0.02);
}

#[test]
fn symmetric_shapes_are_mirror_symmetric() {
    use ShapeKind::*;
    let (w, h) = (101, 81);
    for kind in [
        Oval,
        Rectangle,
        RoundedRectangle,
        Triangle,
        Diamond,
        Pentagon,
        Hexagon,
        ArrowUp,
        ArrowDown,
        Star4,
        Star5,
        Star6,
    ] {
        let px = filled(kind, w, h);
        let mut differ = 0;
        for y in 0..h {
            for x in 0..w {
                if px[(y * w + x) as usize] != px[(y * w + (w - 1 - x)) as usize] {
                    differ += 1;
                }
            }
        }
        // Rounding along slanted edges may differ by a pixel per row.
        assert!(differ <= 2 * h as usize, "{kind:?}: {differ} pixels differ");
    }
}

#[test]
fn arrows_point_their_way() {
    // The tip is filled at the middle of its edge; the corners beside it
    // are not.
    let (w, h) = (100, 100);
    let at = |px: &[bool], x: u32, y: u32| px[(y * w + x) as usize];
    let right = filled(ShapeKind::ArrowRight, w, h);
    assert!(at(&right, 97, 50) && !at(&right, 97, 10) && !at(&right, 97, 90));
    let left = filled(ShapeKind::ArrowLeft, w, h);
    assert!(at(&left, 2, 50) && !at(&left, 2, 10) && !at(&left, 2, 90));
    let up = filled(ShapeKind::ArrowUp, w, h);
    assert!(at(&up, 50, 2) && !at(&up, 10, 2) && !at(&up, 90, 2));
    let down = filled(ShapeKind::ArrowDown, w, h);
    assert!(at(&down, 50, 97) && !at(&down, 10, 97) && !at(&down, 90, 97));
}

// --- ShapeTool ---------------------------------------------------------------------

struct Rig {
    image: Bitmap,
    preview: Layer,
    settings: Settings,
    events: Vec<super::super::Event>,
}

impl Rig {
    fn new() -> Rig {
        Rig {
            image: Bitmap::new(80, 60, Rgba::WHITE),
            preview: Layer::new(80, 60, Rgba::TRANSPARENT),
            settings: Settings::default(),
            events: Vec::new(),
        }
    }

    fn run<R>(&mut self, f: impl FnOnce(&mut ToolContext) -> R) -> R {
        let mut ctx = ToolContext {
            image: &self.image,
            preview: &mut self.preview,
            settings: &self.settings,
            events: &mut self.events,
            seed: 1,
        };
        f(&mut ctx)
    }

    fn drag(&mut self, tool: &mut ShapeTool, from: (f64, f64), to: (f64, f64), button: Button) {
        let (a, b) = (Point::new(from.0, from.1), Point::new(to.0, to.1));
        self.run(|ctx| {
            tool.pointer_down(ctx, a, button);
            tool.pointer_move(ctx, b);
            tool.pointer_up(ctx, b)
        });
    }

    fn at(&self, x: i32, y: i32) -> Rgba {
        self.preview.bitmap().get(x, y).unwrap()
    }
}

#[test]
fn a_drawn_shape_stays_editable_in_its_frame() {
    let mut rig = Rig::new();
    let mut tool = ShapeTool::default();
    rig.drag(&mut tool, (10.0, 10.0), (30.0, 20.0), Button::Primary);
    assert!(tool.is_editing() && tool.has_drawing());
    let overlay = tool.overlay();
    assert_eq!(overlay.frame, Some(RectF::new(10.0, 10.0, 21.0, 11.0)));
    assert!(overlay.grips);
    // The outline covers both corner pixels; nothing outside the frame.
    assert_eq!(rig.at(10, 10), Rgba::BLACK);
    assert_eq!(rig.at(30, 20), Rgba::BLACK);
    assert_eq!(rig.at(20, 15), Rgba::TRANSPARENT);
    assert_eq!(rig.at(31, 20), Rgba::TRANSPARENT);
    // A press inside moves it; a press outside does not belong to it.
    assert!(!tool.resets_at(Point::new(20.0, 15.0), &rig.settings));
    assert!(tool.resets_at(Point::new(60.0, 50.0), &rig.settings));
    rig.drag(&mut tool, (20.0, 15.0), (40.0, 35.0), Button::Primary);
    assert_eq!(
        tool.overlay().frame,
        Some(RectF::new(30.0, 30.0, 21.0, 11.0))
    );
    assert_eq!(rig.at(10, 10), Rgba::TRANSPARENT);
    assert_eq!(rig.at(30, 30), Rgba::BLACK);
}

#[test]
fn a_click_without_a_drag_draws_nothing() {
    let mut rig = Rig::new();
    let mut tool = ShapeTool::default();
    rig.drag(&mut tool, (10.0, 10.0), (10.0, 10.0), Button::Primary);
    assert!(!tool.is_editing());
    assert_eq!(rig.preview.content(), None);
}

#[test]
fn fill_uses_the_other_color_and_the_right_button_swaps_them() {
    let mut rig = Rig::new();
    rig.settings.fill = ShapePaint::Solid;
    rig.settings.secondary = Rgba([0, 0, 255, 255]);
    let mut tool = ShapeTool::default();
    rig.drag(&mut tool, (10.0, 10.0), (30.0, 30.0), Button::Primary);
    assert_eq!(rig.at(10, 10), Rgba::BLACK);
    assert_eq!(rig.at(20, 20), Rgba([0, 0, 255, 255]));
    tool.clean();
    rig.drag(&mut tool, (40.0, 10.0), (60.0, 30.0), Button::Secondary);
    assert_eq!(rig.at(40, 10), Rgba([0, 0, 255, 255]));
    assert_eq!(rig.at(50, 20), Rgba::BLACK);
}

#[test]
fn thick_outlines_stay_inside_the_frame() {
    let mut rig = Rig::new();
    rig.settings.line_thickness = 5;
    let mut tool = ShapeTool::default();
    rig.drag(&mut tool, (10.0, 10.0), (40.0, 30.0), Button::Primary);
    let content = rig.preview.content().unwrap();
    assert_eq!(
        (content.x, content.y, content.right(), content.bottom()),
        (10, 10, 41, 31)
    );
    assert_eq!(rig.at(14, 20), Rgba::BLACK);
    assert_eq!(rig.at(15, 20), Rgba::TRANSPARENT);
}

#[test]
fn shift_draws_a_square() {
    let mut rig = Rig::new();
    rig.settings.shift = true;
    let mut tool = ShapeTool::default();
    rig.drag(&mut tool, (10.0, 10.0), (40.0, 20.0), Button::Primary);
    assert_eq!(
        tool.overlay().frame,
        Some(RectF::new(10.0, 10.0, 31.0, 31.0))
    );
}

#[test]
fn rotating_turns_the_frame_and_the_shape() {
    let mut rig = Rig::new();
    rig.settings.shape = ShapeKind::RightTriangle;
    rig.settings.fill = ShapePaint::Solid;
    rig.settings.secondary = Rgba::BLACK;
    let mut tool = ShapeTool::default();
    rig.drag(&mut tool, (10.0, 10.0), (49.0, 29.0), Button::Primary);
    // The right angle is at the bottom left of the 40 × 20 frame.
    assert_eq!(rig.at(11, 28), Rgba::BLACK);
    assert_eq!(rig.at(47, 11), Rgba::TRANSPARENT);
    rig.run(|ctx| tool.rotate(ctx, Rotation::Right));
    assert_eq!(
        tool.overlay().frame,
        Some(RectF::new(10.0, 10.0, 20.0, 40.0))
    );
    // A quarter turn clockwise moves the right angle to the top left.
    assert_eq!(rig.at(11, 11), Rgba::BLACK);
    assert_eq!(rig.at(28, 47), Rgba::TRANSPARENT);
}
