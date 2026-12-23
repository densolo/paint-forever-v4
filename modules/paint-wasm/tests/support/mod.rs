//! Shared helpers for the behavior tests, ported from the Swift app's
//! `PaintForeverTests/Support`.
//!
//! Every test talks to the core only through `PaintDriver`. When the core
//! API changes, the driver changes and the tests stay as they are.
#![allow(dead_code, unused_imports)]

pub mod brush_cases;
pub mod driver;
pub mod png;
pub mod readback;
pub mod stroke_reading;
pub mod test_image;

pub use brush_cases::{BrushInputMode, BrushStrokeCase};
pub use driver::PaintDriver;
pub use paint_wasm::pixels::color::Rgba;
pub use paint_wasm::pixels::geom::Rect;
pub use paint_wasm::pixels::geom::RectF;
pub use paint_wasm::pixels::ops::Rotation;
pub use paint_wasm::tools::{BrushStyle, ShapeKind, ToolId};
pub use readback::{is_close, BitmapExt, BLACK, BLUE, CLEAR, GREEN, RED, WHITE};
pub use stroke_reading::StrokeReading;
pub use test_image::make_image;

/// Asserts that a pixel is close to a color (per channel, 12 by default).
#[macro_export]
macro_rules! assert_pixel {
    ($bitmap:expr, $x:expr, $y:expr, $color:expr) => {
        $crate::assert_pixel!($bitmap, $x, $y, $color, "")
    };
    ($bitmap:expr, $x:expr, $y:expr, $color:expr, $msg:expr) => {{
        use $crate::support::BitmapExt as _;
        let actual = ($bitmap).pixel($x, $y);
        assert!(
            $crate::support::is_close(actual, $color, 12),
            "pixel ({}, {}) is {:?}, expected {:?}. {}",
            $x,
            $y,
            actual,
            $color,
            $msg
        );
    }};
}

/// Asserts that a rect (from `bounds_of` and friends) is within `accuracy`
/// pixels of `(x, y, w, h)` on every edge (3 by default, for stroke caps).
#[macro_export]
macro_rules! assert_rect {
    ($actual:expr, $expected:expr) => {
        $crate::assert_rect!($actual, $expected, 3)
    };
    ($actual:expr, $expected:expr, $accuracy:expr) => {{
        let expected: (i32, i32, i32, i32) = $expected;
        let actual: Option<$crate::support::Rect> = $actual;
        let a =
            actual.unwrap_or_else(|| panic!("expected a rect close to {:?}, got none", expected));
        let (x, y, w, h) = expected;
        let ok = (a.x - x).abs() <= $accuracy
            && (a.y - y).abs() <= $accuracy
            && (a.right() - (x + w)).abs() <= $accuracy
            && (a.bottom() - (y + h)).abs() <= $accuracy;
        assert!(
            ok,
            "rect {:?} is not within {} px of {:?}",
            a, $accuracy, expected
        );
    }};
}

/// Asserts that nothing differs from white.
#[macro_export]
macro_rules! assert_blank {
    ($bitmap:expr) => {
        $crate::assert_blank!($bitmap, "")
    };
    ($bitmap:expr, $msg:expr) => {{
        use $crate::support::BitmapExt as _;
        let bounds = ($bitmap).painted_bounds();
        assert!(
            bounds.is_none(),
            "expected a blank white image, painted {:?}. {}",
            bounds,
            $msg
        );
    }};
}
