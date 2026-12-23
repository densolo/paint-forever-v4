//! Reads a rendered brush stroke back against the clicks that drew it
//! (Swift's `StrokeReading`): gaps along the center line, and paint that
//! spilled far from it.

use paint_wasm::pixels::bitmap::Bitmap;
use paint_wasm::pixels::color::Rgba;

use super::readback::BitmapExt;

#[derive(Clone, Copy, Debug)]
pub struct Gap {
    /// Length in pixels; 0 when the center line is painted all along.
    pub length: f64,
    pub at: (f64, f64),
}

#[derive(Clone, Copy, Debug)]
pub struct Line {
    /// The longest unpainted stretch with paint on both sides.
    pub interior_gap: Gap,
    pub head_gap: Gap,
    pub tail_gap: Gap,
}

#[derive(Clone, Copy, Debug)]
pub struct Spill {
    pub distance: f64,
    pub at: (i32, i32),
}

pub struct StrokeReading {
    pub lines: Vec<Line>,
    pub spill: Spill,
}

pub const SAMPLE_STEP: f64 = 0.5;

impl StrokeReading {
    /// `corner_radius`: samples this close to a turn are not read.
    pub fn new(
        bitmap: &Bitmap,
        strokes: &[Vec<(f64, f64)>],
        corner_radius: f64,
        is_painted: impl Fn(Rgba) -> bool,
    ) -> StrokeReading {
        let lines = strokes
            .iter()
            .map(|s| read_line(bitmap, s, corner_radius, &is_painted))
            .collect();
        StrokeReading {
            lines,
            spill: farthest_paint(bitmap, strokes, &is_painted),
        }
    }
}

/// Points every `SAMPLE_STEP` px along the polyline, both ends included.
pub fn samples(points: &[(f64, f64)]) -> Vec<(f64, f64)> {
    let Some(&first) = points.first() else {
        return Vec::new();
    };
    let mut out = vec![first];
    let mut prev = first;
    for &next in &points[1..] {
        let len = (next.0 - prev.0).hypot(next.1 - prev.1);
        let steps = (len / SAMPLE_STEP).ceil() as usize;
        for step in 1..=steps {
            let t = step as f64 / steps as f64;
            out.push((
                prev.0 + (next.0 - prev.0) * t,
                prev.1 + (next.1 - prev.1) * t,
            ));
        }
        prev = next;
    }
    out
}

fn segment_distance(p: (f64, f64), a: (f64, f64), b: (f64, f64)) -> f64 {
    let (dx, dy) = (b.0 - a.0, b.1 - a.1);
    let len2 = dx * dx + dy * dy;
    let t = if len2 == 0.0 {
        0.0
    } else {
        (((p.0 - a.0) * dx + (p.1 - a.1) * dy) / len2).clamp(0.0, 1.0)
    };
    (p.0 - (a.0 + t * dx)).hypot(p.1 - (a.1 + t * dy))
}

/// Distance from `p` to the nearest of the polylines.
pub fn distance_to(p: (f64, f64), strokes: &[Vec<(f64, f64)>]) -> f64 {
    let mut best = f64::INFINITY;
    for points in strokes {
        if points.len() == 1 {
            best = best.min((p.0 - points[0].0).hypot(p.1 - points[0].1));
        }
        for pair in points.windows(2) {
            best = best.min(segment_distance(p, pair[0], pair[1]));
        }
    }
    best
}

fn read_line(
    bitmap: &Bitmap,
    points: &[(f64, f64)],
    corner_radius: f64,
    is_painted: &impl Fn(Rgba) -> bool,
) -> Line {
    let samples = samples(points);
    let corners = if points.len() > 2 {
        &points[1..points.len() - 1]
    } else {
        &[][..]
    };
    let painted: Vec<bool> = samples
        .iter()
        .map(|&(x, y)| {
            if corners
                .iter()
                .any(|c| (c.0 - x).hypot(c.1 - y) < corner_radius)
            {
                return true;
            }
            let (px, py) = (x.floor() as i32, y.floor() as i32);
            if px < 0 || py < 0 || px >= bitmap.width() as i32 || py >= bitmap.height() as i32 {
                return false;
            }
            is_painted(bitmap.pixel(px, py))
        })
        .collect();
    let mut runs: Vec<(usize, usize)> = Vec::new();
    let mut start = None;
    for (i, &set) in painted.iter().enumerate() {
        match (set, start) {
            (false, None) => start = Some(i),
            (true, Some(s)) => {
                runs.push((s, i));
                start = None;
            }
            _ => {}
        }
    }
    if let Some(s) = start {
        runs.push((s, painted.len()));
    }
    let gap = |run: Option<(usize, usize)>| match run {
        Some((a, b)) if b > a => Gap {
            length: (b - a) as f64 * SAMPLE_STEP,
            at: samples[a],
        },
        _ => Gap {
            length: 0.0,
            at: samples.first().copied().unwrap_or((0.0, 0.0)),
        },
    };
    let head = runs.iter().copied().find(|r| r.0 == 0);
    let tail = runs
        .iter()
        .copied()
        .rev()
        .find(|r| r.1 == painted.len() && r.0 > 0);
    let interior = runs
        .iter()
        .copied()
        .filter(|r| Some(*r) != head && Some(*r) != tail)
        .max_by_key(|r| r.1 - r.0);
    Line {
        interior_gap: gap(interior),
        head_gap: gap(head),
        tail_gap: gap(tail),
    }
}

fn farthest_paint(
    bitmap: &Bitmap,
    strokes: &[Vec<(f64, f64)>],
    is_painted: &impl Fn(Rgba) -> bool,
) -> Spill {
    let mut farthest = Spill {
        distance: 0.0,
        at: (0, 0),
    };
    for y in 0..bitmap.height() as i32 {
        for x in 0..bitmap.width() as i32 {
            if is_painted(bitmap.pixel(x, y)) {
                let d = distance_to((x as f64 + 0.5, y as f64 + 0.5), strokes);
                if d > farthest.distance {
                    farthest = Spill {
                        distance: d,
                        at: (x, y),
                    };
                }
            }
        }
    }
    farthest
}
