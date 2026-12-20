//! Rectangle and free-form selection (Swift's `SelectionRectInstrument` and
//! `SelectionPolyInstrument`). Both work the same way once the area is
//! chosen, so one tool covers both, with a mode.
//!
//! - Dragging chooses the area: a rectangle, or an outline that closes on
//!   release. The area's pixels become *floating*; the image is unchanged.
//! - Dragging the body moves the floating pixels; dragging a grip scales
//!   them. The first change makes the selection "changed": the preview then
//!   shows the source area filled with the secondary color and the floating
//!   pixels at their new place (Swift's `cuttedRect` and `selectedImage`).
//! - A press outside, a tool switch or a command commits the change as one
//!   undo step. An unchanged selection commits nothing.
//! - In transparent mode, floating pixels in the secondary color are
//!   see-through (`selectionTransparent`).

use super::{Button, Outcome, Overlay, Settings, Tool, ToolContext};
use crate::bitmap::Bitmap;
use crate::color::Rgba;
use crate::geom::{union_into, Point, Rect, RectF};
use crate::raster::fill_polygon;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SelectMode {
    Rect,
    FreeForm,
}

/// What a press on a selection grabs (Swift's `RectPointGrip`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Grip {
    None,
    Body,
    Border,
    Left,
    Right,
    Top,
    Bottom,
    TopLeft,
    TopRight,
    BottomLeft,
    BottomRight,
}

/// Grip geometry in screen pixels (Swift's `ResizeGrip`): a 5 px square
/// 1 px outside the frame, plus a margin that still counts as a hit.
const GRIP_SIDE: f64 = 5.0;
const GRIP_BORDER: f64 = 1.0;
const GRIP_SLACK: f64 = 3.0;
/// How far outside the frame a press still grabs the border.
const BORDER_SLACK: f64 = 4.0;

enum Gesture {
    Idle,
    /// A rectangle being drawn.
    Creating {
        start: Point,
        end: Point,
    },
    /// A free-form outline being drawn.
    Outlining {
        points: Vec<Point>,
    },
    /// The floating pixels being moved or scaled.
    Moving {
        grip: Grip,
        start: Point,
        end: Point,
    },
}

/// Where floating pixels came from. Committing a changed selection fills it
/// with the secondary color.
struct Source {
    rect: Rect,
    /// Inside-the-outline flags, one per pixel of `rect`; `None` for a
    /// rectangle.
    mask: Option<Vec<bool>>,
}

struct Floating {
    /// `None` for pasted pixels, which leave nothing behind.
    source: Option<Source>,
    /// The floating pixels, transparent outside a free-form outline. `None`
    /// once deleted.
    pixels: Option<Bitmap>,
    /// Where the pixels are drawn, scaled to fit.
    rect: RectF,
}

pub struct SelectionTool {
    mode: SelectMode,
    gesture: Gesture,
    floating: Option<Floating>,
    changed: bool,
}

impl SelectionTool {
    pub fn new(mode: SelectMode) -> SelectionTool {
        SelectionTool {
            mode,
            gesture: Gesture::Idle,
            floating: None,
            changed: false,
        }
    }

    pub fn mode(&self) -> SelectMode {
        self.mode
    }

    /// Whether an area is selected (Swift's `hasSelection`).
    pub fn has_selection(&self) -> bool {
        self.floating.is_some()
    }

    /// The selection's current rectangle, including a move in progress.
    pub fn current_rect(&self) -> Option<RectF> {
        let floating = self.floating.as_ref()?;
        Some(match &self.gesture {
            Gesture::Moving { grip, start, end } => {
                resize_or_move(floating.rect, end.x - start.x, end.y - start.y, *grip)
            }
            _ => floating.rect,
        })
    }

    /// Selects the whole image (Swift's `SelectAllCommand`).
    pub fn select_all(&mut self, ctx: &mut ToolContext) {
        self.clean_state();
        self.lift(ctx.image, ctx.image.bounds(), None);
    }

    /// Selects a rectangle, as if it had been dragged.
    pub fn select_rect(&mut self, ctx: &mut ToolContext, rect: Rect) {
        self.clean_state();
        if let Some(rect) = ctx.image.clip(rect) {
            self.lift(ctx.image, rect, None);
        }
    }

    /// Places pixels as a changed floating selection at `at` (paste and the
    /// text box).
    pub fn paste(&mut self, ctx: &mut ToolContext, pixels: Bitmap, at: Point) {
        self.clean_state();
        let rect = RectF::new(at.x, at.y, pixels.width() as f64, pixels.height() as f64);
        self.floating = Some(Floating {
            source: None,
            pixels: Some(pixels),
            rect,
        });
        self.changed = true;
        self.redraw(ctx);
    }

    /// Deletes the floating pixels: committing then leaves only the source
    /// area, filled with the secondary color (Swift's `cutImage`).
    pub fn delete(&mut self, ctx: &mut ToolContext) {
        if let Some(floating) = &mut self.floating {
            floating.pixels = None;
            self.changed = true;
            self.redraw(ctx);
        }
    }

    /// Scales the selection to `w` × `h`, keeping its top-left corner (the
    /// Resize dialog with a selection).
    pub fn resize_to(&mut self, ctx: &mut ToolContext, w: f64, h: f64) {
        if let Some(floating) = &mut self.floating {
            floating.rect.w = w.max(1.0);
            floating.rect.h = h.max(1.0);
            self.changed = true;
            self.redraw(ctx);
        }
    }

    /// Replaces the floating pixels by `f(pixels)` (rotate or flip the
    /// selection). The rectangle takes the new size, keeping its top-left.
    pub fn transform(&mut self, ctx: &mut ToolContext, f: impl Fn(&Bitmap) -> Bitmap) {
        let current = self.render(None);
        if let (Some(floating), Some(current)) = (&mut self.floating, current) {
            let out = f(&current);
            floating.rect.w = out.width() as f64;
            floating.rect.h = out.height() as f64;
            floating.pixels = Some(out);
            self.changed = true;
            self.redraw(ctx);
        }
    }

    /// The floating pixels as they are shown: scaled to the current
    /// rectangle, transparent outside a free-form outline. With
    /// `transparent`, pixels of that color become transparent too.
    pub fn render(&self, transparent: Option<Rgba>) -> Option<Bitmap> {
        let floating = self.floating.as_ref()?;
        let pixels = floating.pixels.as_ref()?;
        let dest = self.current_rect()?.round();
        let mut out = Bitmap::new(dest.w as u32, dest.h as u32, Rgba::TRANSPARENT);
        scale_into(pixels, dest.w, dest.h, |x, y, c| {
            if c.alpha() > 0 && Some(c) != transparent {
                out.set(x, y, c);
            }
        });
        Some(out)
    }

    /// Takes the selected area's pixels from the image.
    fn lift(&mut self, image: &Bitmap, rect: Rect, mask: Option<Vec<bool>>) {
        let mut pixels = image.crop(rect, Rgba::TRANSPARENT);
        if let Some(mask) = &mask {
            for (i, &inside) in mask.iter().enumerate() {
                if !inside {
                    pixels.set(i as i32 % rect.w, i as i32 / rect.w, Rgba::TRANSPARENT);
                }
            }
        }
        self.floating = Some(Floating {
            source: Some(Source { rect, mask }),
            pixels: Some(pixels),
            rect: RectF::from_rect(rect),
        });
        self.changed = false;
    }

    /// Ends drawing a rectangle.
    fn finish_rect(&mut self, image: &Bitmap, start: Point, end: Point) {
        let rect = RectF::from_points(start, end);
        if rect.w < 1.0 || rect.h < 1.0 {
            return;
        }
        if let Some(rect) = image.clip(rect.round()) {
            self.lift(image, rect, None);
        }
    }

    /// Ends drawing an outline: closes it and selects what is inside.
    fn finish_outline(&mut self, image: &Bitmap, points: &[Point]) {
        let points: Vec<Point> = points
            .iter()
            .map(|p| Point::new(p.x.round(), p.y.round()))
            .collect();
        let x0 = points.iter().map(|p| p.x).fold(f64::MAX, f64::min);
        let y0 = points.iter().map(|p| p.y).fold(f64::MAX, f64::min);
        let x1 = points.iter().map(|p| p.x).fold(f64::MIN, f64::max);
        let y1 = points.iter().map(|p| p.y).fold(f64::MIN, f64::max);
        let Some(bounds) = Rect::from_corners(x0 as i32, y0 as i32, x1 as i32, y1 as i32) else {
            return;
        };
        let Some(rect) = image.clip(bounds) else {
            return;
        };
        let mut mask = vec![false; rect.area()];
        fill_polygon(&points, &mut |x, y| {
            if rect.contains(x, y) {
                mask[((y - rect.y) * rect.w + (x - rect.x)) as usize] = true;
            }
        });
        if mask.iter().any(|&m| m) {
            self.lift(image, rect, Some(mask));
        }
    }

    /// Redraws the preview: the vacated source area and the floating pixels.
    fn redraw(&mut self, ctx: &mut ToolContext) {
        ctx.preview.clear();
        if !self.changed {
            return;
        }
        let Some(floating) = &self.floating else {
            return;
        };
        let secondary = ctx.settings.secondary;
        let mut changed: Option<Rect> = None;
        if let Some(source) = &floating.source {
            let bitmap = ctx.preview.bitmap_mut();
            for i in 0..source.rect.area() {
                let inside = source.mask.as_ref().is_none_or(|m| m[i]);
                if inside {
                    let x = source.rect.x + i as i32 % source.rect.w;
                    let y = source.rect.y + i as i32 / source.rect.w;
                    bitmap.set(x, y, secondary);
                }
            }
            union_into(&mut changed, Some(source.rect));
        }
        if let Some(pixels) = &floating.pixels {
            let dest = self.current_rect().unwrap_or(floating.rect).round();
            let transparent = ctx.settings.transparent_selection.then_some(secondary);
            let bitmap = ctx.preview.bitmap_mut();
            scale_into(pixels, dest.w, dest.h, |x, y, c| {
                if c.alpha() > 0 && Some(c) != transparent {
                    bitmap.set(dest.x + x, dest.y + y, c);
                }
            });
            union_into(&mut changed, Some(dest));
        }
        ctx.preview.mark(changed);
    }

    fn match_grip(&self, p: Point, settings: &Settings) -> Grip {
        match self.current_rect() {
            Some(rect) => match_grip(rect, p, settings.screen_scale),
            None => Grip::None,
        }
    }

    fn clean_state(&mut self) {
        self.gesture = Gesture::Idle;
        self.floating = None;
        self.changed = false;
    }
}

impl Tool for SelectionTool {
    fn pointer_down(&mut self, ctx: &mut ToolContext, p: Point, _button: Button) {
        if self.floating.is_some() {
            let grip = self.match_grip(p, ctx.settings);
            if grip != Grip::None {
                self.gesture = Gesture::Moving {
                    grip,
                    start: p,
                    end: p,
                };
                return;
            }
            self.clean_state();
            ctx.preview.clear();
        }
        self.gesture = match self.mode {
            SelectMode::Rect => Gesture::Creating { start: p, end: p },
            SelectMode::FreeForm => Gesture::Outlining { points: vec![p] },
        };
    }

    fn pointer_move(&mut self, ctx: &mut ToolContext, p: Point) {
        match &mut self.gesture {
            Gesture::Idle => {}
            Gesture::Creating { end, .. } => *end = p,
            Gesture::Outlining { points } => points.push(p),
            Gesture::Moving { end, .. } => {
                *end = p;
                self.changed = true;
                self.redraw(ctx);
            }
        }
    }

    fn pointer_up(&mut self, ctx: &mut ToolContext, p: Point) -> Outcome {
        self.pointer_move(ctx, p);
        match std::mem::replace(&mut self.gesture, Gesture::Idle) {
            Gesture::Idle => {}
            Gesture::Creating { start, end } => self.finish_rect(ctx.image, start, end),
            Gesture::Outlining { points } => self.finish_outline(ctx.image, &points),
            Gesture::Moving { grip, start, end } => {
                if let Some(floating) = &mut self.floating {
                    floating.rect =
                        resize_or_move(floating.rect, end.x - start.x, end.y - start.y, grip)
                            .normalized();
                }
                self.redraw(ctx);
            }
        }
        Outcome::Keep
    }

    fn finish(&mut self, ctx: &mut ToolContext) {
        self.redraw(ctx);
    }

    fn refresh(&mut self, ctx: &mut ToolContext) {
        self.redraw(ctx);
    }

    fn has_drawing(&self) -> bool {
        self.changed
    }

    fn resets_at(&self, p: Point, settings: &Settings) -> bool {
        self.match_grip(p, settings) == Grip::None
    }

    fn clean(&mut self) {
        self.clean_state();
    }

    fn overlay(&self) -> Overlay {
        match &self.gesture {
            Gesture::Creating { start, end } => {
                let frame = RectF::from_points(*start, *end);
                Overlay {
                    frame: Some(frame),
                    grips: false,
                    outline: Vec::new(),
                    size: Some((frame.w.round(), frame.h.round())),
                }
            }
            Gesture::Outlining { points } => {
                let x0 = points.iter().map(|p| p.x).fold(f64::MAX, f64::min);
                let y0 = points.iter().map(|p| p.y).fold(f64::MAX, f64::min);
                let x1 = points.iter().map(|p| p.x).fold(f64::MIN, f64::max);
                let y1 = points.iter().map(|p| p.y).fold(f64::MIN, f64::max);
                Overlay {
                    frame: None,
                    grips: false,
                    outline: points.clone(),
                    size: Some(((x1 - x0).round(), (y1 - y0).round())),
                }
            }
            _ => match self.current_rect() {
                Some(rect) => {
                    let rect = rect.normalized();
                    Overlay {
                        frame: Some(rect),
                        grips: true,
                        outline: Vec::new(),
                        size: Some((rect.w.round(), rect.h.round())),
                    }
                }
                None => Overlay::default(),
            },
        }
    }

    fn as_selection(&mut self) -> Option<&mut SelectionTool> {
        Some(self)
    }
}

/// Moves or resizes `rect` by a pointer delta, depending on the grip
/// (Swift's `ResizeFrame.resizeOrMoveRect`, with a top-left origin).
pub fn resize_or_move(rect: RectF, dx: f64, dy: f64, grip: Grip) -> RectF {
    let mut r = rect;
    let left = |r: &mut RectF| {
        r.x += dx;
        r.w -= dx;
    };
    let top = |r: &mut RectF| {
        r.y += dy;
        r.h -= dy;
    };
    match grip {
        Grip::None => {}
        Grip::Body | Grip::Border => r = r.offset(dx, dy),
        Grip::Left => left(&mut r),
        Grip::Right => r.w += dx,
        Grip::Top => top(&mut r),
        Grip::Bottom => r.h += dy,
        Grip::TopLeft => {
            left(&mut r);
            top(&mut r);
        }
        Grip::TopRight => {
            r.w += dx;
            top(&mut r);
        }
        Grip::BottomLeft => {
            left(&mut r);
            r.h += dy;
        }
        Grip::BottomRight => {
            r.w += dx;
            r.h += dy;
        }
    }
    r
}

/// What a press at `p` grabs on a frame. `scale` is image pixels per screen
/// pixel, since grips have a fixed size on screen.
pub fn match_grip(rect: RectF, p: Point, scale: f64) -> Grip {
    let r = rect.normalized();
    let out = (GRIP_BORDER + GRIP_SIDE / 2.0) * scale;
    let half = (GRIP_SIDE / 2.0 + GRIP_SLACK) * scale;
    let (cx, cy) = (r.x + r.w / 2.0, r.y + r.h / 2.0);
    let grips = [
        (Grip::TopLeft, r.x - out, r.y - out),
        (Grip::TopRight, r.right() + out, r.y - out),
        (Grip::BottomLeft, r.x - out, r.bottom() + out),
        (Grip::BottomRight, r.right() + out, r.bottom() + out),
        (Grip::Top, cx, r.y - out),
        (Grip::Right, r.right() + out, cy),
        (Grip::Bottom, cx, r.bottom() + out),
        (Grip::Left, r.x - out, cy),
    ];
    for (grip, gx, gy) in grips {
        if (p.x - gx).abs() <= half && (p.y - gy).abs() <= half {
            return grip;
        }
    }
    if r.contains(p) {
        return Grip::Body;
    }
    if r.inset(-BORDER_SLACK * scale).contains(p) {
        return Grip::Border;
    }
    Grip::None
}

/// Nearest-neighbor scaling of `src` to `w` × `h`; calls `put(x, y, color)`
/// for every destination pixel.
fn scale_into(src: &Bitmap, w: i32, h: i32, mut put: impl FnMut(i32, i32, Rgba)) {
    let sw = src.width() as i32;
    let sh = src.height() as i32;
    if sw == 0 || sh == 0 {
        return;
    }
    for y in 0..h {
        let sy = ((y as i64 * sh as i64) / h as i64) as i32;
        for x in 0..w {
            let sx = ((x as i64 * sw as i64) / w as i64) as i32;
            if let Some(c) = src.get(sx, sy) {
                put(x, y, c);
            }
        }
    }
}

#[cfg(test)]
#[path = "selection_tests.rs"]
mod tests;
