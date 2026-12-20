//! Brush strokes described as clicks (Swift's `BrushStrokeCase` and
//! `BrushInputMode`), on a 220 × 220 canvas in top-left coordinates. Most
//! cases are one stroke; fill cases are several strokes in a row.

use std::f64::consts::PI;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BrushInputMode {
    /// One drag event per click point, so the brush sees long segments.
    Clicks,
    /// A drag event every 2 px, like a real mouse.
    Drag,
}

impl BrushInputMode {
    pub const ALL: [BrushInputMode; 2] = [BrushInputMode::Clicks, BrushInputMode::Drag];

    pub fn name(self) -> &'static str {
        match self {
            BrushInputMode::Clicks => "clicks",
            BrushInputMode::Drag => "drag",
        }
    }
}

#[derive(Clone, Debug)]
pub struct BrushStrokeCase {
    pub group: &'static str,
    pub name: String,
    pub strokes: Vec<Vec<(f64, f64)>>,
}

fn case(group: &'static str, name: &str, points: &[(f64, f64)]) -> BrushStrokeCase {
    BrushStrokeCase {
        group,
        name: name.to_string(),
        strokes: vec![points.to_vec()],
    }
}

impl BrushStrokeCase {
    pub const CANVAS_SIZE: u32 = 220;

    pub fn all() -> Vec<BrushStrokeCase> {
        let mut all = Vec::new();
        all.extend(Self::right_angle_turns());
        all.extend(Self::turn_angles());
        all.extend(Self::repeated_turns());
        all.extend(Self::alternating_turns());
        all.extend(Self::straight_lengths());
        all.extend(Self::fill_area());
        all
    }

    /// All 4 headings, each turning both ways.
    fn right_angle_turns() -> Vec<BrushStrokeCase> {
        let g = "90° turn";
        vec![
            case(g, "right, down", &[(30., 50.), (150., 50.), (150., 170.)]),
            case(g, "right, up", &[(30., 170.), (150., 170.), (150., 50.)]),
            case(g, "left, down", &[(190., 50.), (70., 50.), (70., 170.)]),
            case(g, "left, up", &[(190., 170.), (70., 170.), (70., 50.)]),
            case(g, "down, right", &[(50., 30.), (50., 150.), (170., 150.)]),
            case(g, "down, left", &[(170., 30.), (170., 150.), (50., 150.)]),
            case(g, "up, right", &[(50., 190.), (50., 70.), (170., 70.)]),
            case(g, "up, left", &[(170., 190.), (170., 70.), (50., 70.)]),
        ]
    }

    /// Heading right, then turning by an angle, both ways. 180° is a U-turn.
    fn turn_angles() -> Vec<BrushStrokeCase> {
        let mut out = Vec::new();
        for degrees in [30, 60, 90, 120, 150, 170, 180] {
            for side in [1.0, -1.0] {
                let turn = side * degrees as f64 * PI / 180.0;
                let corner = (110.0, 110.0);
                let end = (corner.0 + 80.0 * turn.cos(), corner.1 + 80.0 * turn.sin());
                let label = format!(
                    "{degrees}° {}",
                    if side > 0.0 {
                        "clockwise"
                    } else {
                        "counterclockwise"
                    }
                );
                out.push(case("Turn angle", &label, &[(30.0, 110.0), corner, end]));
            }
        }
        out
    }

    fn repeated_turns() -> Vec<BrushStrokeCase> {
        let g = "Repeated turns";
        vec![
            case(
                g,
                "square, clockwise",
                &[
                    (40., 40.),
                    (180., 40.),
                    (180., 180.),
                    (40., 180.),
                    (40., 40.),
                ],
            ),
            case(
                g,
                "square, counterclockwise",
                &[
                    (40., 40.),
                    (40., 180.),
                    (180., 180.),
                    (180., 40.),
                    (40., 40.),
                ],
            ),
            case(g, "octagon, clockwise", &polygon(8, 80.0, true)),
            case(g, "octagon, counterclockwise", &polygon(8, 80.0, false)),
            case(g, "24-gon, clockwise", &polygon(24, 80.0, true)),
            case(
                g,
                "36-gon, small, counterclockwise",
                &polygon(36, 50.0, false),
            ),
            case(
                g,
                "square spiral",
                &[
                    (30., 30.),
                    (190., 30.),
                    (190., 190.),
                    (50., 190.),
                    (50., 60.),
                    (160., 60.),
                    (160., 160.),
                    (80., 160.),
                    (80., 90.),
                    (130., 90.),
                    (130., 130.),
                ],
            ),
        ]
    }

    fn alternating_turns() -> Vec<BrushStrokeCase> {
        let g = "Alternating turns";
        let zigzag = |low: f64, high: f64| -> Vec<(f64, f64)> {
            (0..)
                .map(|i| 20 + i * 30)
                .take_while(|&x| x <= 200)
                .enumerate()
                .map(|(i, x)| (x as f64, if i % 2 == 0 { low } else { high }))
                .collect()
        };
        vec![
            case(g, "zigzag", &zigzag(60.0, 160.0)),
            case(g, "shallow zigzag", &zigzag(100.0, 115.0)),
            case(
                g,
                "staircase",
                &[
                    (30., 190.),
                    (30., 150.),
                    (70., 150.),
                    (70., 110.),
                    (110., 110.),
                    (110., 70.),
                    (150., 70.),
                    (150., 30.),
                    (190., 30.),
                ],
            ),
            case(
                g,
                "S-curve",
                &[
                    (30., 40.),
                    (150., 40.),
                    (190., 80.),
                    (150., 110.),
                    (70., 110.),
                    (30., 140.),
                    (70., 180.),
                    (190., 180.),
                ],
            ),
        ]
    }

    fn straight_lengths() -> Vec<BrushStrokeCase> {
        let g = "Straight length";
        vec![
            case(g, "long horizontal", &[(10., 110.), (210., 110.)]),
            case(g, "long vertical", &[(110., 10.), (110., 210.)]),
            case(g, "long diagonal", &[(20., 200.), (200., 20.)]),
            case(
                g,
                "10 px legs",
                &[
                    (60., 160.),
                    (70., 160.),
                    (70., 150.),
                    (80., 150.),
                    (80., 140.),
                    (90., 140.),
                    (90., 130.),
                    (100., 130.),
                    (100., 120.),
                    (110., 120.),
                    (110., 110.),
                    (120., 110.),
                    (120., 100.),
                ],
            ),
            case(
                g,
                "short, then long",
                &[(30., 60.), (40., 60.), (40., 190.), (190., 190.)],
            ),
            case(
                g,
                "long, then short",
                &[(30., 30.), (190., 30.), (190., 40.), (40., 40.)],
            ),
        ]
    }

    /// Covering the area from (30, 30) to (190, 190), like painting a
    /// background with the brush.
    fn fill_area() -> Vec<BrushStrokeCase> {
        let g = "Fill area";
        let rows = |name: &str, spacing: f64, varied: bool, varied_start: bool| BrushStrokeCase {
            group: g,
            name: name.to_string(),
            strokes: left_to_right_rows(spacing, varied, varied_start),
        };
        vec![
            rows(
                "rows left to right, 10 px apart, varied click intervals",
                10.0,
                true,
                false,
            ),
            rows(
                "rows left to right, 20 px apart, varied click intervals",
                20.0,
                true,
                false,
            ),
            rows(
                "rows left to right, 10 px apart, same clicks",
                10.0,
                false,
                false,
            ),
            rows(
                "rows left to right, 10 px apart, varied start",
                10.0,
                false,
                true,
            ),
            BrushStrokeCase {
                group: g,
                name: "diagonal scribble".to_string(),
                strokes: vec![diagonal_scribble(12.0)],
            },
        ]
    }
}

fn left_to_right_rows(
    spacing: f64,
    varied_intervals: bool,
    varied_start: bool,
) -> Vec<Vec<(f64, f64)>> {
    let mut out = Vec::new();
    let mut row = 0usize;
    let mut y = 30.0;
    while y <= 190.0 {
        let start_x = if varied_start {
            20.0 + (row * 7 % 25) as f64
        } else {
            30.0
        };
        if !varied_intervals {
            out.push(vec![(start_x, y), (190.0, y)]);
        } else {
            let first = 12.0 + (row * 17 % 41) as f64;
            let mut xs = vec![start_x];
            let mut x = start_x + first;
            while x < 190.0 {
                xs.push(x);
                x += 40.0;
            }
            xs.push(190.0);
            out.push(xs.into_iter().map(|x| (x, y)).collect());
        }
        row += 1;
        y += spacing;
    }
    out
}

fn diagonal_scribble(spacing: f64) -> Vec<(f64, f64)> {
    let ends = |k: usize| {
        let sum = 60.0 + k as f64 * spacing;
        let top = ((sum - 30.0).min(190.0), (sum - 190.0).max(30.0));
        let bottom = ((sum - 190.0).max(30.0), (sum - 30.0).min(190.0));
        (top, bottom)
    };
    let count = (320.0 / spacing) as usize;
    let mut out = Vec::new();
    for k in 0..=count {
        let (top, bottom) = ends(k);
        if k % 2 == 0 {
            out.extend([bottom, top]);
        } else {
            out.extend([top, bottom]);
        }
    }
    out
}

/// A closed regular polygon around the canvas center, starting on the left.
fn polygon(sides: usize, radius: f64, clockwise: bool) -> Vec<(f64, f64)> {
    let center = BrushStrokeCase::CANVAS_SIZE as f64 / 2.0;
    (0..=sides)
        .map(|i| {
            let dir = if clockwise { 1.0 } else { -1.0 };
            let angle = PI + dir * 2.0 * PI * i as f64 / sides as f64;
            (center + radius * angle.cos(), center + radius * angle.sin())
        })
        .collect()
}
