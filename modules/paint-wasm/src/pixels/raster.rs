//! Rasterizing strokes and shapes into pixels.
//!
//! Hard (aliased) primitives, as MS Paint draws with the pencil, the line
//! tool and the eraser, call `plot(x, y)` once per pixel. Soft primitives,
//! for brushes, call `plot(x, y, coverage)` with a coverage in `0.0..=1.0`.
//!
//! Pens of odd width are centered on the pixel under the point, pens of even
//! width on the pixel corner nearest to it, so a pen of width `w` always
//! covers exactly `w` pixels across.

use crate::pixels::geom::Point;

/// The center of a pen of `width` pixels placed at `p` (see the module docs).
pub fn pen_center(p: Point, width: u32) -> Point {
    if width % 2 == 1 {
        Point::new(p.x.floor() + 0.5, p.y.floor() + 0.5)
    } else {
        Point::new(p.x.round(), p.y.round())
    }
}

/// The pixels of a Bresenham line between two pixels, both included.
///
/// Like Swift's `LineUtils.bresenhamLinePoints`, the line is always traced
/// in the same direction (smaller x first, then smaller y) and reversed if
/// needed, so a segment covers the same pixels whichever way it is drawn.
pub fn line_pixels(from: (i32, i32), to: (i32, i32)) -> Vec<(i32, i32)> {
    let reverse = if from.0 != to.0 {
        from.0 > to.0
    } else {
        from.1 > to.1
    };
    let (a, b) = if reverse { (to, from) } else { (from, to) };
    let (x1, y1) = b;
    let dx = (x1 - a.0).abs();
    let dy = (y1 - a.1).abs();
    let sx = if a.0 < x1 { 1 } else { -1 };
    let sy = if a.1 < y1 { 1 } else { -1 };
    let mut err = dx - dy;
    let (mut x, mut y) = a;
    let mut points = Vec::with_capacity((dx.max(dy) + 1) as usize);
    loop {
        points.push((x, y));
        if x == x1 && y == y1 {
            break;
        }
        let e2 = 2 * err;
        if e2 > -dy {
            err -= dy;
            x += sx;
        }
        if e2 < dx {
            err += dx;
            y += sy;
        }
    }
    if reverse {
        points.reverse();
    }
    points
}

/// Distance from `p` to the segment `a`–`b`, and the position of the
/// nearest point along the segment (`0.0` at `a`, `1.0` at `b`).
pub fn segment_distance(p: Point, a: Point, b: Point) -> (f64, f64) {
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    let len2 = dx * dx + dy * dy;
    let t = if len2 == 0.0 {
        0.0
    } else {
        (((p.x - a.x) * dx + (p.y - a.y) * dy) / len2).clamp(0.0, 1.0)
    };
    let nx = a.x + t * dx;
    let ny = a.y + t * dy;
    ((p.x - nx).hypot(p.y - ny), t)
}

/// A hard, round-capped segment `width` pixels wide. Width 1 is a Bresenham
/// line between the pixels under `a` and `b`.
pub fn hard_segment(a: Point, b: Point, width: u32, plot: &mut dyn FnMut(i32, i32)) {
    if width <= 1 {
        for (x, y) in line_pixels(a.pixel(), b.pixel()) {
            plot(x, y);
        }
        return;
    }
    let ca = pen_center(a, width);
    let cb = pen_center(b, width);
    let r = width as f64 / 2.0;
    let x0 = (ca.x.min(cb.x) - r).floor() as i32;
    let y0 = (ca.y.min(cb.y) - r).floor() as i32;
    let x1 = (ca.x.max(cb.x) + r).ceil() as i32;
    let y1 = (ca.y.max(cb.y) + r).ceil() as i32;
    for y in y0..y1 {
        for x in x0..x1 {
            let c = Point::new(x as f64 + 0.5, y as f64 + 0.5);
            if segment_distance(c, ca, cb).0 <= r + 1e-9 {
                plot(x, y);
            }
        }
    }
}

/// A square pen of `size` pixels dragged from `a` to `b` (the eraser). The
/// square's top-left is `size / 2` pixels up and left of the pixel under the
/// point, like Swift's `EraseInstrument`.
pub fn square_segment(a: Point, b: Point, size: u32, plot: &mut dyn FnMut(i32, i32)) {
    let size = size.max(1) as i32;
    let half = size / 2;
    let path = line_pixels(a.pixel(), b.pixel());
    let (mut x0, mut y0, mut x1, mut y1) = (i32::MAX, i32::MAX, i32::MIN, i32::MIN);
    for &(x, y) in &path {
        x0 = x0.min(x);
        y0 = y0.min(y);
        x1 = x1.max(x);
        y1 = y1.max(y);
    }
    // Stamp into a mask first, so each pixel is plotted once.
    let w = (x1 - x0 + size) as usize;
    let h = (y1 - y0 + size) as usize;
    let mut mask = vec![false; w * h];
    for &(x, y) in &path {
        for dy in 0..size {
            let row = (y - y0 + dy) as usize * w;
            for dx in 0..size {
                mask[row + (x - x0 + dx) as usize] = true;
            }
        }
    }
    for (i, &on) in mask.iter().enumerate() {
        if on {
            plot(x0 - half + (i % w) as i32, y0 - half + (i / w) as i32);
        }
    }
}

/// An antialiased, round-capped segment with the given radius. `plot`
/// receives each touched pixel's coverage.
pub fn soft_segment(a: Point, b: Point, radius: f64, plot: &mut dyn FnMut(i32, i32, f64)) {
    let reach = radius + 1.0;
    let x0 = (a.x.min(b.x) - reach).floor() as i32;
    let y0 = (a.y.min(b.y) - reach).floor() as i32;
    let x1 = (a.x.max(b.x) + reach).ceil() as i32;
    let y1 = (a.y.max(b.y) + reach).ceil() as i32;
    for y in y0..y1 {
        for x in x0..x1 {
            let c = Point::new(x as f64 + 0.5, y as f64 + 0.5);
            let d = segment_distance(c, a, b).0;
            let coverage = (radius + 0.5 - d).clamp(0.0, 1.0);
            if coverage > 0.0 {
                plot(x, y, coverage);
            }
        }
    }
}

/// Fills a polygon by pixel centers with the even-odd rule.
pub fn fill_polygon(points: &[Point], plot: &mut dyn FnMut(i32, i32)) {
    if points.len() < 3 {
        return;
    }
    let y0 = points.iter().map(|p| p.y).fold(f64::MAX, f64::min).floor() as i32;
    let y1 = points.iter().map(|p| p.y).fold(f64::MIN, f64::max).ceil() as i32;
    let mut xs = Vec::new();
    for y in y0..y1 {
        let cy = y as f64 + 0.5;
        xs.clear();
        for i in 0..points.len() {
            let a = points[i];
            let b = points[(i + 1) % points.len()];
            if (a.y <= cy) != (b.y <= cy) {
                xs.push(a.x + (cy - a.y) / (b.y - a.y) * (b.x - a.x));
            }
        }
        xs.sort_by(f64::total_cmp);
        for pair in xs.as_chunks::<2>().0 {
            // Pixels whose centers lie between the two crossings.
            let start = (pair[0] - 0.5).ceil() as i32;
            let end = (pair[1] - 0.5).floor() as i32;
            for x in start..=end {
                plot(x, y);
            }
        }
    }
}

#[cfg(test)]
#[path = "raster_tests.rs"]
mod tests;
