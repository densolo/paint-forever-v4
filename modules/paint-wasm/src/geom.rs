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
