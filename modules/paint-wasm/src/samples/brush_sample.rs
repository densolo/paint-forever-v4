//! Example strokes for the brush picker.

use crate::document::Document;
use crate::pixels::bitmap::Bitmap;
use crate::pixels::color::Rgba;
use crate::pixels::geom::Point;
use crate::tools::brush::BrushStyle;
use crate::tools::{Button, ToolId};

/// Draws one wave-shaped stroke with `style` in `color` on a white
/// `width` × `height` image, the way a user would: press, points every
/// 2 px, release. The size is the style's offered size nearest to a quarter
/// of the height (a sixth for the airbrush, whose spray is wider), so the
/// stroke fits. A fresh document starts the same
/// random sequence every time, so the result is always the same.
pub fn brush_sample(style: BrushStyle, width: u32, height: u32, color: Rgba) -> Bitmap {
    let (w, h) = (width.max(8) as f64, height.max(8) as f64);
    let mut doc = Document::new(width.max(8), height.max(8));
    doc.set_tool(ToolId::Brush);
    doc.set_brush(style);
    doc.set_primary(color);
    let target = if style == BrushStyle::Airbrush {
        h / 6.0
    } else {
        h / 4.0
    };
    let thickness = *style
        .thicknesses()
        .iter()
        .min_by(|a, b| {
            (**a as f64 - target)
                .abs()
                .total_cmp(&(**b as f64 - target).abs())
        })
        .expect("every style offers sizes");
    doc.set_brush_thickness(thickness);

    // How far paint reaches from the stroke's center line: the airbrush
    // sprays within a radius of its whole size.
    let reach = if style == BrushStyle::Airbrush {
        thickness as f64 + 2.0
    } else {
        thickness as f64 / 2.0
    };
    let margin = reach + 3.0;
    let amplitude = (h / 2.0 - margin).max(0.0);
    let (x0, x1) = (margin, w - margin);
    let at = |x: f64| {
        let t = (x - x0) / (x1 - x0);
        Point::new(x, h / 2.0 - amplitude * (t * std::f64::consts::TAU).sin())
    };

    doc.begin_stroke(at(x0), Button::Primary);
    let mut x = x0;
    while x < x1 {
        x = (x + 2.0).min(x1);
        doc.add_point(at(x));
        if style == BrushStyle::Airbrush {
            doc.tick();
        }
    }
    doc.end_stroke(at(x1));
    doc.image().clone()
}

#[cfg(test)]
#[path = "brush_sample_tests.rs"]
mod tests;
