//! Port of `BrushGapTests.swift`: draws `BrushStrokeCase`s with every brush,
//! thickness and input mode, then reads the strokes back:
//! - the center line between the clicks must be painted, with no long
//!   unpainted stretch (gaps);
//! - no paint may land far from the center line (spill);
//! - the stroke must reach its first and last clicks.
//!
//! The Swift app's known-bug tables (texture overflow, unfinished oil
//! brush, dropped release points) are empty here: the brushes were
//! rewritten to avoid those bugs, so every combination must pass.
//!
//! A representative set of cases runs by default; set `BRUSH_TESTS_FULL=1`
//! for all of them.

mod support;
use support::*;

/// Airbrush sprays dots with gaps by design.
const BRUSHES: [BrushStyle; 8] = [
    BrushStyle::Brush,
    BrushStyle::Calligraphy1,
    BrushStyle::Calligraphy2,
    BrushStyle::Marker,
    BrushStyle::Crayon,
    BrushStyle::NaturalPencil,
    BrushStyle::Oil,
    BrushStyle::Watercolor,
];

const REPRESENTATIVE: [&str; 9] = [
    "right, down",
    "down, left",
    "90° counterclockwise",
    "150° clockwise",
    "square, clockwise",
    "zigzag",
    "long horizontal",
    "long diagonal",
    "short, then long",
];

/// Longest unpainted stretch that still counts as texture grain, in px.
const MAX_GAP: f64 = 4.0;
/// Longest unpainted stretch allowed at either end of a stroke, in px.
const MAX_END_GAP: f64 = 2.0;

/// Farthest paint allowed from the center line: 1.5 × the radius
/// (calligraphy nibs reach about 1.4 ×) plus 3 px.
fn max_spill(thickness: u32) -> f64 {
    thickness as f64 / 2.0 * 1.5 + 3.0
}

fn is_painted(c: Rgba) -> bool {
    !is_close(c, WHITE, 4)
}

/// Draws every combination once and collects the failures of all three
/// checks, so the expensive drawing is shared.
fn failures() -> (Vec<String>, Vec<String>, Vec<String>) {
    let full = std::env::var("BRUSH_TESTS_FULL").as_deref() == Ok("1");
    let cases: Vec<BrushStrokeCase> = BrushStrokeCase::all()
        .into_iter()
        .filter(|c| full || REPRESENTATIVE.contains(&c.name.as_str()))
        .collect();
    let (mut gaps, mut spills, mut ends) = (Vec::new(), Vec::new(), Vec::new());
    let mut paint = PaintDriver::default();
    for style in BRUSHES {
        for mode in BrushInputMode::ALL {
            for &thickness in style.thicknesses() {
                for case in &cases {
                    paint.draw_case(case, style, thickness, mode);
                    let reading = StrokeReading::new(paint.image(), &case.strokes, 0.0, is_painted);
                    let label =
                        format!("{style:?}, {}, {thickness} px, {}", mode.name(), case.name);
                    for (i, line) in reading.lines.iter().enumerate() {
                        if line.interior_gap.length > MAX_GAP {
                            gaps.push(format!(
                                "{label}, stroke {}: {} px unpainted from {:?}",
                                i + 1,
                                line.interior_gap.length,
                                line.interior_gap.at
                            ));
                        }
                        if line.head_gap.length > MAX_END_GAP {
                            ends.push(format!(
                                "{label}, stroke {}: starts {} px after the first click",
                                i + 1,
                                line.head_gap.length
                            ));
                        }
                        if line.tail_gap.length > MAX_END_GAP {
                            ends.push(format!(
                                "{label}, stroke {}: ends {} px before the last click",
                                i + 1,
                                line.tail_gap.length
                            ));
                        }
                    }
                    let limit = max_spill(thickness);
                    if reading.spill.distance > limit {
                        spills.push(format!(
                            "{label}: paint at {:?}, {:.1} px from the stroke (limit {limit})",
                            reading.spill.at, reading.spill.distance
                        ));
                    }
                }
            }
        }
    }
    (gaps, spills, ends)
}

fn report(kind: &str, failures: &[String]) {
    assert!(
        failures.is_empty(),
        "{} {kind}:\n{}",
        failures.len(),
        failures
            .iter()
            .take(30)
            .cloned()
            .collect::<Vec<_>>()
            .join("\n")
    );
}

/// One test for all three checks: drawing every combination is the slow
/// part, and Rust tests can't share a cache the way the Swift class did.
#[test]
fn strokes_have_no_gaps_no_spill_and_reach_their_ends() {
    let (gaps, spills, ends) = failures();
    let mut all = Vec::new();
    for (kind, list) in [("gaps", &gaps), ("spills", &spills), ("short ends", &ends)] {
        if !list.is_empty() {
            all.push(format!(
                "{} {kind}:\n{}",
                list.len(),
                list.iter().take(20).cloned().collect::<Vec<_>>().join("\n")
            ));
        }
    }
    report("problem groups", &all);
}

/// The Swift brush dropped points closer than about 8.5 px to the last kept
/// one, including the release point (a known bug there).
#[test]
fn release_point_is_drawn() {
    let mut paint = PaintDriver::default();
    paint.select_brush(BrushStyle::Brush);
    paint.set_brush_thickness(3);
    paint.press(20.0, 50.0);
    paint.drag(30.0, 50.0);
    paint.drag(36.0, 50.0);
    paint.release(36.0, 50.0);

    assert!(
        is_painted(paint.image().pixel(35, 50)),
        "the stroke should reach the release point"
    );
}
