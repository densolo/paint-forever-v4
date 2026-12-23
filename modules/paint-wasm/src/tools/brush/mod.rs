//! Brushes (Swift's `BrushInstrument` with the drawers in `Brushes/`).
//!
//! A stroke accumulates *coverage* (0 to 255 per pixel) in a buffer the size
//! of the image, keeping the maximum where the stroke overlaps itself, so
//! overlaps inside one stroke never build up to solid color. After every
//! event the touched area of the preview is recomposed from the coverage:
//! the brush color with an alpha that depends on the style. Committing
//! blends that over the image, so separate strokes do build up, as in
//! MS Paint.
//!
//! Every pointer position is kept, including the release point, so strokes
//! end where the pointer was released and keep their corners (the Swift
//! brush dropped points within 8.5 px).

mod texture;

use super::{Button, Outcome, Tool, ToolContext};
use crate::pixels::color::Rgba;
use crate::pixels::geom::{Point, Rect};
use crate::pixels::raster::{fill_polygon, soft_segment};
use texture::Texture;

/// The brush styles, in the order of Swift's `BrushCatalog`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BrushStyle {
    Brush,
    Calligraphy1,
    Calligraphy2,
    Airbrush,
    Oil,
    Crayon,
    Marker,
    NaturalPencil,
    Watercolor,
}

impl BrushStyle {
    pub const ALL: [BrushStyle; 9] = [
        BrushStyle::Brush,
        BrushStyle::Calligraphy1,
        BrushStyle::Calligraphy2,
        BrushStyle::Airbrush,
        BrushStyle::Oil,
        BrushStyle::Crayon,
        BrushStyle::Marker,
        BrushStyle::NaturalPencil,
        BrushStyle::Watercolor,
    ];

    /// The sizes the toolbar offers (Swift's `availableThicknesses`).
    pub fn thicknesses(self) -> &'static [u32] {
        match self {
            BrushStyle::Brush => &[1, 3, 5, 8],
            BrushStyle::Calligraphy1 | BrushStyle::Calligraphy2 => &[3, 5, 8, 10],
            BrushStyle::Airbrush => &[4, 8, 16, 24],
            BrushStyle::NaturalPencil => &[4, 6, 8, 10],
            BrushStyle::Oil | BrushStyle::Crayon | BrushStyle::Marker | BrushStyle::Watercolor => {
                &[8, 16, 30, 40]
            }
        }
    }

    fn texture(self) -> Option<&'static Texture> {
        match self {
            BrushStyle::Oil => Some(texture::oil()),
            BrushStyle::Crayon => Some(texture::crayon()),
            BrushStyle::NaturalPencil => Some(texture::pencil()),
            _ => None,
        }
    }
}

/// Opacity of the marker (Swift: `color1.withAlpha(0.7)`).
const MARKER_ALPHA: f64 = 0.7;
/// Opacity of the watercolor brush at the center of the stroke.
const WATERCOLOR_ALPHA: f64 = 0.35;
/// Dot radius of the airbrush (Swift: 1.5 px dots).
const AIRBRUSH_DOT: f64 = 0.75;

#[derive(Default)]
pub struct BrushTool {
    stroke: Option<Stroke>,
}

struct Stroke {
    style: BrushStyle,
    color: Rgba,
    thickness: u32,
    width: i32,
    height: i32,
    /// The main coverage buffer, one byte per image pixel.
    coverage: Vec<u8>,
    /// The brush's half-transparent halo (style `Brush` only).
    halo: Vec<u8>,
    /// Texture brushes: the round cap at the stroke's current end. It is
    /// provisional: the next segment keeps only the part outside its own
    /// body (the outer wedge of a turn) and draws a new cap at its end.
    cap: Vec<u8>,
    cap_area: Option<Rect>,
    last: Point,
    /// Stroke length so far, for texture mapping.
    length: f64,
    /// Where along the texture this stroke starts.
    texture_start: f64,
    rng: Rng,
    /// Whether the pointer moved since the press.
    moved: bool,
}

impl Stroke {
    fn new(ctx: &ToolContext, p: Point, button: Button) -> Stroke {
        let settings = ctx.settings;
        let width = ctx.image.width() as i32;
        let height = ctx.image.height() as i32;
        let style = settings.brush;
        let mut rng = Rng::new(ctx.seed);
        let texture_start = style
            .texture()
            .map_or(0.0, |t| rng.next_f64() * t.width() as f64);
        Stroke {
            style,
            color: settings.color(button),
            thickness: settings.brush_thickness.max(1),
            width,
            height,
            coverage: vec![0; (width * height) as usize],
            halo: if style == BrushStyle::Brush {
                vec![0; (width * height) as usize]
            } else {
                Vec::new()
            },
            cap: if style.texture().is_some() {
                vec![0; (width * height) as usize]
            } else {
                Vec::new()
            },
            cap_area: None,
            last: p,
            length: 0.0,
            texture_start,
            rng,
            moved: false,
        }
    }

    fn radius(&self) -> f64 {
        self.thickness as f64 / 2.0
    }

    /// Raises the coverage at (x, y) to `value` (0..=1).
    fn cover(buffer: &mut [u8], width: i32, height: i32, x: i32, y: i32, value: f64) {
        if x < 0 || y < 0 || x >= width || y >= height {
            return;
        }
        let i = (y * width + x) as usize;
        let v = (value.clamp(0.0, 1.0) * 255.0).round() as u8;
        if v > buffer[i] {
            buffer[i] = v;
        }
    }

    /// Adds the segment from the last point to `p`; returns the area touched.
    fn segment_to(&mut self, p: Point) -> Option<Rect> {
        let a = self.last;
        let len = a.distance(p);
        let touched = match self.style {
            BrushStyle::Brush => self.round_segment(a, p, true),
            BrushStyle::Watercolor => self.round_segment(a, p, false),
            BrushStyle::Calligraphy1 => self.nib_segment(a, p, -std::f64::consts::FRAC_PI_4),
            BrushStyle::Calligraphy2 => self.nib_segment(a, p, std::f64::consts::FRAC_PI_4),
            BrushStyle::Airbrush => self.spray(p),
            BrushStyle::Marker => self.marker_segment(a, p),
            BrushStyle::Oil | BrushStyle::Crayon | BrushStyle::NaturalPencil => {
                self.texture_segment(a, p)
            }
        };
        self.length += len;
        self.last = p;
        touched
    }

    /// Brush and watercolor: an antialiased round stroke. The brush adds a
    /// half-transparent halo 1 px wider on each side (Swift's
    /// `BrushDrawer`).
    fn round_segment(&mut self, a: Point, b: Point, halo: bool) -> Option<Rect> {
        let r = self.radius();
        let (w, h) = (self.width, self.height);
        let soft = self.style == BrushStyle::Watercolor;
        let coverage = &mut self.coverage;
        soft_segment(a, b, r, &mut |x, y, c| {
            let value = if soft {
                // A soft edge: full in the middle, fading over the outer half.
                let center = Point::new(x as f64 + 0.5, y as f64 + 0.5);
                let d = crate::pixels::raster::segment_distance(center, a, b).0;
                (1.0 - (d / r.max(0.5) - 0.5).max(0.0) * 2.0).clamp(0.0, 1.0) * c
            } else {
                c
            };
            Stroke::cover(coverage, w, h, x, y, value);
        });
        if halo && self.thickness > 1 {
            let halo_buf = &mut self.halo;
            soft_segment(a, b, r + 1.0, &mut |x, y, c| {
                Stroke::cover(halo_buf, w, h, x, y, c);
            });
        }
        reach(a, b, r + 2.0)
    }

    /// Calligraphy: a 1 px nib, rotated by `angle`, swept along the path
    /// every half pixel (Swift's `CalligraphyLine`).
    fn nib_segment(&mut self, a: Point, b: Point, angle: f64) -> Option<Rect> {
        let t = self.thickness as f64;
        let nib = ((t - angle.sin().abs()) / angle.cos().abs()).max(0.1);
        // Swift rotates a vertical nib in bottom-left coordinates; with a
        // top-left origin the direction's y flips.
        let (nx, ny) = (-angle.sin() * nib / 2.0, -angle.cos() * nib / 2.0);
        let len = a.distance(b);
        let steps = ((len / 0.5).ceil() as usize).max(1);
        let (w, h) = (self.width, self.height);
        let coverage = &mut self.coverage;
        for i in 0..=steps {
            let f = i as f64 / steps as f64;
            let c = Point::new(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f);
            let p0 = Point::new(c.x - nx, c.y - ny);
            let p1 = Point::new(c.x + nx, c.y + ny);
            soft_segment(p0, p1, 0.5, &mut |x, y, v| {
                Stroke::cover(coverage, w, h, x, y, v);
            });
        }
        reach(a, b, nib / 2.0 + 2.0)
    }

    /// Airbrush: `thickness` dots at random places within `thickness`
    /// pixels of the point (Swift's `AirBrushLine.airbrushRandom`).
    fn spray(&mut self, p: Point) -> Option<Rect> {
        let radius = self.thickness as f64;
        let (w, h) = (self.width, self.height);
        for _ in 0..self.thickness {
            let angle = self.rng.next_f64() * std::f64::consts::TAU;
            let r = self.rng.next_f64().sqrt() * radius;
            let c = Point::new(p.x + r * angle.cos(), p.y + r * angle.sin());
            let coverage = &mut self.coverage;
            soft_segment(c, c, AIRBRUSH_DOT, &mut |x, y, v| {
                Stroke::cover(coverage, w, h, x, y, v);
            });
        }
        reach(p, p, radius + 2.0)
    }

    /// Marker: a flat, hard-edged band as wide as the thickness, with round
    /// joins and flat ends; a click is a square.
    fn marker_segment(&mut self, a: Point, b: Point) -> Option<Rect> {
        let r = self.radius();
        let (w, h) = (self.width, self.height);
        let coverage = &mut self.coverage;
        let mut plot = |x: i32, y: i32| Stroke::cover(coverage, w, h, x, y, 1.0);
        let len = a.distance(b);
        if len < 1e-9 {
            if !self.moved {
                let square = [
                    Point::new(a.x - r, a.y - r),
                    Point::new(a.x + r, a.y - r),
                    Point::new(a.x + r, a.y + r),
                    Point::new(a.x - r, a.y + r),
                ];
                fill_polygon(&square, &mut plot);
            }
            return reach(a, b, r + 1.0);
        }
        let (nx, ny) = (-(b.y - a.y) / len * r, (b.x - a.x) / len * r);
        let band = [
            Point::new(a.x + nx, a.y + ny),
            Point::new(b.x + nx, b.y + ny),
            Point::new(b.x - nx, b.y - ny),
            Point::new(a.x - nx, a.y - ny),
        ];
        fill_polygon(&band, &mut plot);
        if self.moved {
            // A round join with the previous segment.
            let steps = 24;
            let disc: Vec<Point> = (0..steps)
                .map(|i| {
                    let t = i as f64 / steps as f64 * std::f64::consts::TAU;
                    Point::new(a.x + r * t.cos(), a.y + r * t.sin())
                })
                .collect();
            fill_polygon(&disc, &mut plot);
        }
        reach(a, b, r + 1.0)
    }

    /// Texture brushes: the texture runs along the stroke, its height across
    /// the stroke's width. The distance along the stroke (plus a random
    /// start, so neighboring strokes don't band) picks the column, the
    /// signed distance from the center line picks the row.
    ///
    /// Each segment paints only its body: the pixels whose projection falls
    /// between its ends. Round caps would overlap the next segments' bodies
    /// with unrelated texels, and a drag sends a segment every 2 px, so
    /// caps stamped rings into the texture and dark discs on the corners.
    /// Instead one provisional cap sits at the stroke's current end (see
    /// `cap`); a new segment keeps the part of it outside its own body,
    /// which covers the start of the stroke and the outer wedge of a turn.
    fn texture_segment(&mut self, a: Point, b: Point) -> Option<Rect> {
        let texture = self.style.texture()?;
        let r = self.radius();
        let len = a.distance(b);
        let (ux, uy) = if len > 1e-9 {
            ((b.x - a.x) / len, (b.y - a.y) / len)
        } else {
            (1.0, 0.0)
        };
        let scale = self.thickness as f64 / texture.height() as f64;
        let start = self.texture_start + self.length;
        let (w, h) = (self.width, self.height);
        // Where (x, y) falls relative to this segment: distance along it
        // from `a`, signed distance across it, distance to it.
        let locate = |x: i32, y: i32| {
            let c = Point::new(x as f64 + 0.5, y as f64 + 0.5);
            let (dx, dy) = (c.x - a.x, c.y - a.y);
            let along = dx * ux + dy * uy;
            let across = dy * ux - dx * uy;
            let (d, _) = crate::pixels::raster::segment_distance(c, a, b);
            (along, across, d)
        };
        let in_body =
            |along: f64, d: f64| len > 1e-9 && (0.0..=len).contains(&along) && d <= r + 0.5;

        // Keep the old cap where this body doesn't reach.
        let old_cap = self.cap_area.take();
        if let Some(area) = old_cap {
            for y in area.y..area.bottom() {
                for x in area.x..area.right() {
                    let i = (y * w + x) as usize;
                    let v = std::mem::take(&mut self.cap[i]);
                    let (along, _, d) = locate(x, y);
                    if v > 0 && !in_body(along, d) && v > self.coverage[i] {
                        self.coverage[i] = v;
                    }
                }
            }
        }

        let sample = |along: f64, across: f64, d: f64| {
            let u = (start + along) / scale;
            let v = (across.clamp(-r, r) + r) / scale;
            texture.sample(u, v) * (r + 0.5 - d).clamp(0.0, 1.0)
        };
        let area = reach(a, b, r + 1.0)?;
        let mut cap_area: Option<Rect> = None;
        for y in area.y..area.bottom() {
            for x in area.x..area.right() {
                let (along, across, d) = locate(x, y);
                if d > r + 0.5 {
                    continue;
                }
                if in_body(along, d) {
                    Stroke::cover(&mut self.coverage, w, h, x, y, sample(along, across, d));
                } else if along > len || len <= 1e-9 {
                    // The new end cap.
                    let end_d = (x as f64 + 0.5 - b.x).hypot(y as f64 + 0.5 - b.y);
                    if end_d <= r + 0.5 && x >= 0 && y >= 0 && x < w && y < h {
                        let i = (y * w + x) as usize;
                        self.cap[i] =
                            (sample(along, across, end_d).clamp(0.0, 1.0) * 255.0).round() as u8;
                        crate::pixels::geom::union_into(&mut cap_area, Rect::new(x, y, 1, 1));
                    }
                }
            }
        }
        self.cap_area = cap_area;
        let mut touched = Some(area);
        crate::pixels::geom::union_into(&mut touched, old_cap);
        touched
    }

    /// The preview alpha for a pixel's coverage.
    fn alpha(&self, i: usize) -> f64 {
        let cap = self.cap.get(i).copied().unwrap_or(0);
        let c = self.coverage[i].max(cap) as f64 / 255.0;
        match self.style {
            BrushStyle::Brush => {
                let halo = self.halo.get(i).map_or(0.0, |&h| h as f64 / 255.0);
                c + halo * 0.5 * (1.0 - c)
            }
            BrushStyle::Marker => c * MARKER_ALPHA,
            BrushStyle::Watercolor => c * WATERCOLOR_ALPHA,
            _ => c,
        }
    }

    /// Recomposes the preview inside `area` from the coverage.
    fn compose(&self, ctx: &mut ToolContext, area: Rect) {
        let Some(area) = ctx.preview.bitmap().clip(area) else {
            return;
        };
        let [r, g, b, a] = self.color.0;
        if self.color.is_transparent() {
            for y in area.y..area.bottom() {
                for x in area.x..area.right() {
                    let alpha = self.alpha((y * self.width + x) as usize);
                    ctx.preview.cut(x, y, (alpha * 255.0).round() as u8);
                }
            }
            ctx.preview.mark(Some(area));
            return;
        }
        let bitmap = ctx.preview.bitmap_mut();
        for y in area.y..area.bottom() {
            for x in area.x..area.right() {
                let i = (y * self.width + x) as usize;
                let alpha = (self.alpha(i) * a as f64).round() as u8;
                let color = if alpha == 0 {
                    Rgba::TRANSPARENT
                } else {
                    Rgba([r, g, b, alpha])
                };
                bitmap.set(x, y, color);
            }
        }
        ctx.preview.mark(Some(area));
    }
}

/// The pixel area within `margin` of the segment `a`–`b`.
fn reach(a: Point, b: Point, margin: f64) -> Option<Rect> {
    Rect::from_corners(
        (a.x.min(b.x) - margin).floor() as i32,
        (a.y.min(b.y) - margin).floor() as i32,
        (a.x.max(b.x) + margin).ceil() as i32,
        (a.y.max(b.y) + margin).ceil() as i32,
    )
}

impl BrushTool {
    fn add(&mut self, ctx: &mut ToolContext, p: Point) {
        if let Some(stroke) = &mut self.stroke {
            if p == stroke.last && stroke.moved {
                return;
            }
            let touched = stroke.segment_to(p);
            if p != stroke.last || touched.is_some() {
                stroke.moved |= stroke.length > 0.0;
            }
            if let Some(area) = touched {
                stroke.compose(ctx, area);
            }
        }
    }
}

impl Tool for BrushTool {
    fn pointer_down(&mut self, ctx: &mut ToolContext, p: Point, button: Button) {
        self.stroke = Some(Stroke::new(ctx, p, button));
        self.add(ctx, p);
    }

    fn pointer_move(&mut self, ctx: &mut ToolContext, p: Point) {
        self.add(ctx, p);
    }

    fn pointer_up(&mut self, ctx: &mut ToolContext, p: Point) -> Outcome {
        self.add(ctx, p);
        Outcome::Commit
    }

    fn tick(&mut self, ctx: &mut ToolContext) {
        if let Some(stroke) = &mut self.stroke {
            if stroke.style == BrushStyle::Airbrush {
                let p = stroke.last;
                if let Some(area) = stroke.spray(p) {
                    stroke.compose(ctx, area);
                }
            }
        }
    }

    fn has_drawing(&self) -> bool {
        self.stroke.is_some()
    }

    fn clean(&mut self) {
        self.stroke = None;
    }
}

/// A small deterministic random number generator (xorshift64*), so a
/// replayed stroke sprays the same dots.
struct Rng(u64);

impl Rng {
    fn new(seed: u64) -> Rng {
        Rng(seed.wrapping_mul(0x9E37_79B9_7F4A_7C15) | 1)
    }

    fn next_u64(&mut self) -> u64 {
        let mut x = self.0;
        x ^= x >> 12;
        x ^= x << 25;
        x ^= x >> 27;
        self.0 = x;
        x.wrapping_mul(0x2545_F491_4F6C_DD1D)
    }

    /// A number in `0.0..1.0`.
    fn next_f64(&mut self) -> f64 {
        (self.next_u64() >> 11) as f64 / (1u64 << 53) as f64
    }
}

#[cfg(test)]
#[path = "mod_tests.rs"]
mod tests;
