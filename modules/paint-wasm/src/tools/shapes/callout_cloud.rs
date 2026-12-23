//! Cloud callout: a scalloped cloud over the top 78 % of the box and two
//! small "thought" bubbles towards the bottom left.

use super::geometry::{ellipse, fit};
use super::Shape;
use crate::pixels::geom::{Point, RectF};
use std::f64::consts::TAU;

pub struct CalloutCloud;

const BODY: f64 = 0.78;
/// Number of bumps, and how far they stand out (a fraction of the radius).
const LOBES: f64 = 10.0;
const BUMP: f64 = 0.12;
/// The bubbles: center and radius as fractions of the box.
const BUBBLES: [(f64, f64, f64); 2] = [(0.22, 0.86, 0.05), (0.1, 0.97, 0.03)];

impl Shape for CalloutCloud {
    fn paths(&self, r: RectF) -> Vec<Vec<Point>> {
        // Bumps are |sin|: round on the outside, pinched where they meet.
        // The cloud is then scaled to fill its part of the box, so it
        // touches the frame wherever its bumps fall.
        let n = (((r.w + r.h) * 1.5).ceil() as usize).max(120);
        let raw: Vec<(f64, f64)> = (0..n)
            .map(|i| {
                let a = TAU * i as f64 / n as f64;
                let k = 1.0 + BUMP * (LOBES * a / 2.0).sin().abs();
                (k * a.cos(), k * a.sin())
            })
            .collect();
        let cloud = fit(RectF::new(r.x, r.y, r.w, r.h * BODY), &raw);
        let mut paths = vec![cloud];
        for (u, v, radius) in BUBBLES {
            let (bw, bh) = (r.w * radius, r.h * radius);
            paths.push(ellipse(RectF::new(
                r.x + r.w * u - bw,
                r.y + r.h * v - bh,
                2.0 * bw,
                2.0 * bh,
            )));
        }
        paths
    }
}
