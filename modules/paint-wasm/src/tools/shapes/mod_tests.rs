use super::*;
use crate::pixels::raster::fill_polygon;

/// The pixels a shape's paths fill in a `w` × `h` box.
fn filled(kind: ShapeKind, w: u32, h: u32) -> Vec<bool> {
    let mut out = vec![false; (w * h) as usize];
    for path in kind.shape().paths(RectF::new(0.0, 0.0, w as f64, h as f64)) {
        fill_polygon(&path, &mut |x, y| {
            if x >= 0 && y >= 0 && (x as u32) < w && (y as u32) < h {
                out[(y as u32 * w + x as u32) as usize] = true;
            }
        });
    }
    out
}

#[test]
fn every_path_stays_inside_its_box() {
    let r = RectF::new(3.0, 5.0, 61.0, 37.0);
    for kind in ShapeKind::ALL {
        let paths = kind.shape().paths(r);
        assert!(!paths.is_empty(), "{kind:?}");
        for path in paths {
            assert!(path.len() >= 3, "{kind:?}: {} points", path.len());
            for p in path {
                assert!(
                    p.x >= r.x - 1e-9
                        && p.x <= r.right() + 1e-9
                        && p.y >= r.y - 1e-9
                        && p.y <= r.bottom() + 1e-9,
                    "{kind:?}: {p:?} outside {r:?}"
                );
            }
        }
    }
}

#[test]
fn every_shape_covers_a_sensible_share_of_its_box() {
    for kind in ShapeKind::ALL {
        let px = filled(kind, 120, 90);
        let share = px.iter().filter(|&&b| b).count() as f64 / px.len() as f64;
        // The four-point star is the thinnest, at about a quarter.
        assert!((0.2..=1.0).contains(&share), "{kind:?}: {share:.2}");
    }
    let share = |kind| {
        let px = filled(kind, 120, 90);
        px.iter().filter(|&&b| b).count() as f64 / px.len() as f64
    };
    assert_eq!(share(ShapeKind::Rectangle), 1.0);
    assert!((share(ShapeKind::Oval) - std::f64::consts::FRAC_PI_4).abs() < 0.02);
    assert!((share(ShapeKind::Diamond) - 0.5).abs() < 0.02);
}

#[test]
fn symmetric_shapes_are_mirror_symmetric() {
    use ShapeKind::*;
    let (w, h) = (101, 81);
    for kind in [
        Oval,
        Rectangle,
        RoundedRectangle,
        Triangle,
        Diamond,
        Pentagon,
        Hexagon,
        ArrowUp,
        ArrowDown,
        Star4,
        Star5,
        Star6,
    ] {
        let px = filled(kind, w, h);
        let mut differ = 0;
        for y in 0..h {
            for x in 0..w {
                if px[(y * w + x) as usize] != px[(y * w + (w - 1 - x)) as usize] {
                    differ += 1;
                }
            }
        }
        // Rounding along slanted edges may differ by a pixel per row.
        assert!(differ <= 2 * h as usize, "{kind:?}: {differ} pixels differ");
    }
}

#[test]
fn arrows_point_their_way() {
    // The tip is filled at the middle of its edge; the corners beside it
    // are not.
    let (w, h) = (100, 100);
    let at = |px: &[bool], x: u32, y: u32| px[(y * w + x) as usize];
    let right = filled(ShapeKind::ArrowRight, w, h);
    assert!(at(&right, 97, 50) && !at(&right, 97, 10) && !at(&right, 97, 90));
    let left = filled(ShapeKind::ArrowLeft, w, h);
    assert!(at(&left, 2, 50) && !at(&left, 2, 10) && !at(&left, 2, 90));
    let up = filled(ShapeKind::ArrowUp, w, h);
    assert!(at(&up, 50, 2) && !at(&up, 10, 2) && !at(&up, 90, 2));
    let down = filled(ShapeKind::ArrowDown, w, h);
    assert!(at(&down, 50, 97) && !at(&down, 10, 97) && !at(&down, 90, 97));
}
