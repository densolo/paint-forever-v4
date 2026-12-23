//! Points and rectangles in image space (top-left origin, 1 unit = 1 pixel).

/// A position in image coordinates. Fractional, because pointer positions
/// are fractional once the canvas is zoomed.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Point {
    pub x: f64,
    pub y: f64,
}

impl Point {
    pub fn new(x: f64, y: f64) -> Point {
        Point { x, y }
    }

    pub fn distance(&self, other: Point) -> f64 {
        (self.x - other.x).hypot(self.y - other.y)
    }

    /// The pixel that contains this point.
    pub fn pixel(&self) -> (i32, i32) {
        (self.x.floor() as i32, self.y.floor() as i32)
    }
}

/// A rectangle in image coordinates with fractional edges (selection frames
/// while they are dragged). `w` and `h` may be negative while a grip is
/// dragged past the opposite edge; `normalized` fixes that.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct RectF {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

impl RectF {
    pub fn new(x: f64, y: f64, w: f64, h: f64) -> RectF {
        RectF { x, y, w, h }
    }

    /// The rectangle spanned by two corners, in any order.
    pub fn from_points(a: Point, b: Point) -> RectF {
        RectF {
            x: a.x.min(b.x),
            y: a.y.min(b.y),
            w: (a.x - b.x).abs(),
            h: (a.y - b.y).abs(),
        }
    }

    pub fn from_rect(r: Rect) -> RectF {
        RectF::new(r.x as f64, r.y as f64, r.w as f64, r.h as f64)
    }

    pub fn right(&self) -> f64 {
        self.x + self.w
    }

    pub fn bottom(&self) -> f64 {
        self.y + self.h
    }

    pub fn normalized(&self) -> RectF {
        RectF::from_points(
            Point::new(self.x, self.y),
            Point::new(self.right(), self.bottom()),
        )
    }

    pub fn contains(&self, p: Point) -> bool {
        p.x >= self.x && p.x < self.right() && p.y >= self.y && p.y < self.bottom()
    }

    pub fn inset(&self, d: f64) -> RectF {
        RectF::new(self.x + d, self.y + d, self.w - 2.0 * d, self.h - 2.0 * d)
    }

    pub fn offset(&self, dx: f64, dy: f64) -> RectF {
        RectF::new(self.x + dx, self.y + dy, self.w, self.h)
    }

    /// The pixel rectangle with rounded edges; at least 1 × 1.
    pub fn round(&self) -> Rect {
        let n = self.normalized();
        let x = n.x.round() as i32;
        let y = n.y.round() as i32;
        let w = ((n.right().round() as i32) - x).max(1);
        let h = ((n.bottom().round() as i32) - y).max(1);
        Rect { x, y, w, h }
    }
}

/// An integer pixel rectangle. Empty rectangles are represented as `None`
/// by the callers (`Option<Rect>`), so `w` and `h` are always positive.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Rect {
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
}

impl Rect {
    /// Returns `None` when the rectangle has no area.
    pub fn new(x: i32, y: i32, w: i32, h: i32) -> Option<Rect> {
        (w > 0 && h > 0).then_some(Rect { x, y, w, h })
    }

    /// Rectangle from inclusive-exclusive corner coordinates.
    pub fn from_corners(x0: i32, y0: i32, x1: i32, y1: i32) -> Option<Rect> {
        Rect::new(x0, y0, x1 - x0, y1 - y0)
    }

    pub fn right(&self) -> i32 {
        self.x + self.w
    }

    pub fn bottom(&self) -> i32 {
        self.y + self.h
    }

    pub fn area(&self) -> usize {
        self.w as usize * self.h as usize
    }

    pub fn contains(&self, x: i32, y: i32) -> bool {
        x >= self.x && x < self.right() && y >= self.y && y < self.bottom()
    }

    pub fn union(&self, other: &Rect) -> Rect {
        let x0 = self.x.min(other.x);
        let y0 = self.y.min(other.y);
        let x1 = self.right().max(other.right());
        let y1 = self.bottom().max(other.bottom());
        Rect {
            x: x0,
            y: y0,
            w: x1 - x0,
            h: y1 - y0,
        }
    }

    pub fn offset(&self, dx: i32, dy: i32) -> Rect {
        Rect {
            x: self.x + dx,
            y: self.y + dy,
            ..*self
        }
    }

    /// Grows the rectangle by `d` on every side.
    pub fn outset(&self, d: i32) -> Rect {
        Rect {
            x: self.x - d,
            y: self.y - d,
            w: self.w + 2 * d,
            h: self.h + 2 * d,
        }
    }

    pub fn intersect(&self, other: &Rect) -> Option<Rect> {
        Rect::from_corners(
            self.x.max(other.x),
            self.y.max(other.y),
            self.right().min(other.right()),
            self.bottom().min(other.bottom()),
        )
    }
}

/// Unions `rect` into an optional accumulator.
pub fn union_into(acc: &mut Option<Rect>, rect: Option<Rect>) {
    if let Some(rect) = rect {
        *acc = Some(match acc {
            Some(current) => current.union(&rect),
            None => rect,
        });
    }
}

#[cfg(test)]
#[path = "geom_tests.rs"]
mod tests;
