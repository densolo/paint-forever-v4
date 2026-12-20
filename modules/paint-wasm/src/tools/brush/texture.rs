//! Brush textures: 8-bit masks converted from the Swift app's texture
//! images by `scripts/convert_textures.py` and embedded in the binary.

use std::sync::OnceLock;

/// A grayscale mask: 255 paints fully, 0 leaves a hole.
pub struct Texture {
    width: usize,
    height: usize,
    data: Vec<u8>,
}

impl Texture {
    /// Parses `width (u16 LE), height (u16 LE), width * height bytes`.
    fn parse(bytes: &[u8]) -> Texture {
        let width = u16::from_le_bytes([bytes[0], bytes[1]]) as usize;
        let height = u16::from_le_bytes([bytes[2], bytes[3]]) as usize;
        let data = bytes[4..4 + width * height].to_vec();
        Texture {
            width,
            height,
            data,
        }
    }

    pub fn width(&self) -> usize {
        self.width
    }

    pub fn height(&self) -> usize {
        self.height
    }

    /// The mask at texture coordinates (u, v), bilinear, in `0.0..=1.0`.
    /// `u` wraps around (the texture repeats along the stroke); `v` is
    /// clamped.
    pub fn sample(&self, u: f64, v: f64) -> f64 {
        let w = self.width as f64;
        let u = (u - 0.5).rem_euclid(w);
        let v = (v - 0.5).clamp(0.0, self.height as f64 - 1.0);
        let x0 = u.floor() as usize % self.width;
        let x1 = (x0 + 1) % self.width;
        let y0 = v.floor() as usize;
        let y1 = (y0 + 1).min(self.height - 1);
        let fx = u - u.floor();
        let fy = v - v.floor();
        let at = |x: usize, y: usize| self.data[y * self.width + x] as f64 / 255.0;
        let top = at(x0, y0) * (1.0 - fx) + at(x1, y0) * fx;
        let bottom = at(x0, y1) * (1.0 - fx) + at(x1, y1) * fx;
        top * (1.0 - fy) + bottom * fy
    }
}

pub fn crayon() -> &'static Texture {
    static T: OnceLock<Texture> = OnceLock::new();
    T.get_or_init(|| Texture::parse(include_bytes!("../../../assets/crayon.mask")))
}

pub fn oil() -> &'static Texture {
    static T: OnceLock<Texture> = OnceLock::new();
    T.get_or_init(|| Texture::parse(include_bytes!("../../../assets/oil.mask")))
}

pub fn pencil() -> &'static Texture {
    static T: OnceLock<Texture> = OnceLock::new();
    T.get_or_init(|| Texture::parse(include_bytes!("../../../assets/pencil.mask")))
}
