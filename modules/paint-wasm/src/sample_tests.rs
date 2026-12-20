use super::*;

const W: u32 = 120;
const H: u32 = 56;
const RED: Rgba = Rgba([200, 30, 30, 255]);

fn painted(image: &Bitmap) -> Vec<(u32, u32, Rgba)> {
    let mut out = Vec::new();
    for y in 0..image.height() {
        for x in 0..image.width() {
            let c = image.get(x as i32, y as i32).expect("inside");
            if c != Rgba::WHITE {
                out.push((x, y, c));
            }
        }
    }
    out
}

#[test]
fn every_style_paints_inside_the_tile_with_a_margin() {
    for style in BrushStyle::ALL {
        let image = brush_sample(style, W, H, RED);
        assert_eq!((image.width(), image.height()), (W, H));
        let px = painted(&image);
        assert!(px.len() > 150, "{style:?} painted only {} pixels", px.len());
        for &(x, y, _) in &px {
            assert!(
                (1..W - 1).contains(&x) && (1..H - 1).contains(&y),
                "{style:?} touches the edge at ({x}, {y})"
            );
        }
    }
}

#[test]
fn samples_use_the_given_color() {
    for style in BrushStyle::ALL {
        let image = brush_sample(style, W, H, RED);
        // The most saturated pixel is the color itself, or a blend of it
        // over white (watercolor is translucent): red stays the strongest
        // channel.
        let reddest = painted(&image)
            .into_iter()
            .map(|(_, _, c)| c)
            .min_by_key(|c| c.0[1])
            .expect("painted");
        assert!(
            reddest.0[0] > reddest.0[1] + 40 && reddest.0[1].abs_diff(reddest.0[2]) < 8,
            "{style:?}: {reddest:?}"
        );
    }
}

#[test]
fn the_same_arguments_give_the_same_pixels() {
    for style in [BrushStyle::Airbrush, BrushStyle::Crayon, BrushStyle::Oil] {
        assert_eq!(
            brush_sample(style, W, H, RED).data(),
            brush_sample(style, W, H, RED).data()
        );
    }
}
