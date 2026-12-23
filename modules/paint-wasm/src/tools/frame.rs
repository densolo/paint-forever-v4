//! The frame around a selection or an editable shape: what a press grabs
//! (grips, body, border), how a drag moves or resizes the frame, the Shift
//! constraint, and the orientation (quarter turns and flips) that Image >
//! Rotate applies. The selection applies the orientation to its pixels, a
//! shape to its geometry, so both move, resize and rotate the same way.

use crate::pixels::geom::{Point, RectF};
use crate::pixels::ops::Rotation;

/// What a press on a frame grabs (Swift's `RectPointGrip`).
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

/// Whether a press at `p` grabs a grip centered on `center` (a line's end),
/// with the same hit area as a frame's grips.
pub fn grip_hit(center: Point, p: Point, scale: f64) -> bool {
    let half = (GRIP_SIDE / 2.0 + GRIP_SLACK) * scale;
    (p.x - center.x).abs() <= half && (p.y - center.y).abs() <= half
}

/// `resize_or_move`, keeping the width-to-height `ratio` when a corner grip
/// is dragged (Shift). The corner opposite the grip stays where it is.
pub fn resize_keeping_ratio(rect: RectF, dx: f64, dy: f64, grip: Grip, ratio: f64) -> RectF {
    let r = resize_or_move(rect, dx, dy, grip);
    let corner = matches!(
        grip,
        Grip::TopLeft | Grip::TopRight | Grip::BottomLeft | Grip::BottomRight
    );
    if !corner || ratio <= 0.0 {
        return r;
    }
    // The larger of the two sizes wins; the other follows the ratio.
    let (w, h) = if r.w.abs() >= r.h.abs() * ratio {
        (r.w, r.w.abs() / ratio * r.h.signum())
    } else {
        (r.h.abs() * ratio * r.w.signum(), r.h)
    };
    let (ax, ay) = match grip {
        Grip::TopLeft => (rect.right(), rect.bottom()),
        Grip::TopRight => (rect.x, rect.bottom()),
        Grip::BottomLeft => (rect.right(), rect.y),
        _ => (rect.x, rect.y),
    };
    let x = if matches!(grip, Grip::TopLeft | Grip::BottomLeft) {
        ax - w
    } else {
        ax
    };
    let y = if matches!(grip, Grip::TopLeft | Grip::TopRight) {
        ay - h
    } else {
        ay
    };
    RectF::new(x, y, w, h)
}

/// The end point of a box drawn from `start` towards `end` whose width is
/// `ratio` times its height (Shift while drawing a shape). The larger extent
/// wins, and the box keeps the direction of the drag.
pub fn constrain_box(start: Point, end: Point, ratio: f64) -> Point {
    let (dx, dy) = (end.x - start.x, end.y - start.y);
    let (sx, sy) = (
        if dx < 0.0 { -1.0 } else { 1.0 },
        if dy < 0.0 { -1.0 } else { 1.0 },
    );
    let (w, h) = if dx.abs() >= dy.abs() * ratio {
        (dx.abs(), dx.abs() / ratio)
    } else {
        (dy.abs() * ratio, dy.abs())
    };
    Point::new(start.x + sx * w, start.y + sy * h)
}

/// Quarter turns and a mirror, as Image > Rotate applies them to a frame's
/// content: a point is mirrored first (if `mirrored`), then turned
/// clockwise `turns` times.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Orientation {
    pub turns: u8,
    pub mirrored: bool,
}

impl Orientation {
    /// This orientation followed by `rotation`.
    pub fn then(self, rotation: Rotation) -> Orientation {
        match rotation {
            Rotation::Right => self.turned(1),
            Rotation::Half => self.turned(2),
            Rotation::Left => self.turned(3),
            // Mirroring after turns undoes their direction: M·Rⁿ = R⁻ⁿ·M.
            Rotation::FlipHorizontal => Orientation {
                turns: (4 - self.turns) % 4,
                mirrored: !self.mirrored,
            },
            // A vertical flip is a horizontal one followed by a half turn.
            Rotation::FlipVertical => self.then(Rotation::FlipHorizontal).turned(2),
        }
    }

    fn turned(self, n: u8) -> Orientation {
        Orientation {
            turns: (self.turns + n) % 4,
            mirrored: self.mirrored,
        }
    }

    /// Whether width and height trade places.
    pub fn swaps_axes(self) -> bool {
        self.turns % 2 == 1
    }

    /// The unturned size of content shown in a `w` × `h` box.
    pub fn local_size(self, w: f64, h: f64) -> (f64, f64) {
        if self.swaps_axes() {
            (h, w)
        } else {
            (w, h)
        }
    }

    /// Maps a point of the unturned `w` × `h` content into the turned box
    /// (whose size is `w` × `h`, or `h` × `w` for odd turns).
    pub fn map(self, p: Point, w: f64, h: f64) -> Point {
        let (mut x, mut y) = (p.x, p.y);
        let (mut bw, mut bh) = (w, h);
        if self.mirrored {
            x = bw - x;
        }
        for _ in 0..self.turns {
            // One clockwise turn of a bw × bh box gives a bh × bw box.
            (x, y) = (bh - y, x);
            (bw, bh) = (bh, bw);
        }
        Point::new(x, y)
    }
}

#[cfg(test)]
#[path = "frame_tests.rs"]
mod tests;
