//! RGBA color, 8 bits per channel, unpremultiplied.

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Rgba(pub [u8; 4]);

impl Rgba {
    pub const WHITE: Rgba = Rgba([255, 255, 255, 255]);
    pub const BLACK: Rgba = Rgba([0, 0, 0, 255]);
    pub const TRANSPARENT: Rgba = Rgba([0, 0, 0, 0]);

    pub fn rgb(r: u8, g: u8, b: u8) -> Rgba {
        Rgba([r, g, b, 255])
    }

    pub fn alpha(&self) -> u8 {
        self.0[3]
    }

    /// A color that clears the picture where it is drawn (Color 1 or Color 2
    /// set to transparent).
    pub fn is_transparent(&self) -> bool {
        self.alpha() == 0
    }

    /// This pixel with `amount` (0–255) of it removed. Pixels with nothing
    /// left all become `TRANSPARENT`, so they count as one color.
    pub fn cut(self, amount: u8) -> Rgba {
        let left = (self.alpha() as u32 * (255 - amount as u32) + 127) / 255;
        if left == 0 {
            return Rgba::TRANSPARENT;
        }
        Rgba([self.0[0], self.0[1], self.0[2], left as u8])
    }

    /// Composites `self` (source) over `dst` with the unpremultiplied
    /// "source over" operator.
    pub fn over(self, dst: Rgba) -> Rgba {
        let sa = self.0[3] as u32;
        if sa == 255 {
            return self;
        }
        if sa == 0 {
            return dst;
        }
        let da = dst.0[3] as u32;
        // Alpha of the result, scaled by 255: sa + da * (1 - sa).
        let out_a = sa * 255 + da * (255 - sa);
        if out_a == 0 {
            return Rgba::TRANSPARENT;
        }
        let mut out = [0u8; 4];
        for (i, channel) in out.iter_mut().take(3).enumerate() {
            let s = self.0[i] as u32;
            let d = dst.0[i] as u32;
            let num = s * sa * 255 + d * da * (255 - sa);
            *channel = ((num + out_a / 2) / out_a) as u8;
        }
        out[3] = ((out_a + 127) / 255) as u8;
        Rgba(out)
    }
}

#[cfg(test)]
#[path = "color_tests.rs"]
mod tests;
