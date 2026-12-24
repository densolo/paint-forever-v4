//! RGBA pixel buffers.

use crate::pixels::color::Rgba;
use crate::pixels::geom::Rect;

/// An RGBA bitmap: 8 bits per channel, unpremultiplied, top-left origin,
/// rows stored top to bottom without padding.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Bitmap {
    width: u32,
    height: u32,
    data: Vec<u8>,
}

impl Bitmap {
    pub fn new(width: u32, height: u32, fill: Rgba) -> Bitmap {
        let data = fill.0.repeat(width as usize * height as usize);
        Bitmap {
            width,
            height,
            data,
        }
    }

    /// Wraps an RGBA buffer; `None` if its length is not `width * height * 4`.
    pub fn from_data(width: u32, height: u32, data: Vec<u8>) -> Option<Bitmap> {
        (data.len() == width as usize * height as usize * 4).then_some(Bitmap {
            width,
            height,
            data,
        })
    }

    pub fn into_data(self) -> Vec<u8> {
        self.data
    }

    pub fn width(&self) -> u32 {
        self.width
    }

    pub fn height(&self) -> u32 {
        self.height
    }

    pub fn data(&self) -> &[u8] {
        &self.data
    }

    pub fn bounds(&self) -> Rect {
        Rect {
            x: 0,
            y: 0,
            w: self.width as i32,
            h: self.height as i32,
        }
    }

    /// Clips `rect` to the bitmap; `None` if nothing is left.
    pub fn clip(&self, rect: Rect) -> Option<Rect> {
        rect.intersect(&self.bounds())
    }

    fn index(&self, x: i32, y: i32) -> Option<usize> {
        if x < 0 || y < 0 || x as u32 >= self.width || y as u32 >= self.height {
            return None;
        }
        Some((y as usize * self.width as usize + x as usize) * 4)
    }

    pub fn get(&self, x: i32, y: i32) -> Option<Rgba> {
        let i = self.index(x, y)?;
        Some(Rgba(self.data[i..i + 4].try_into().unwrap()))
    }

    /// Writes a pixel; returns false (and does nothing) outside the bitmap.
    pub fn set(&mut self, x: i32, y: i32, color: Rgba) -> bool {
        match self.index(x, y) {
            Some(i) => {
                self.data[i..i + 4].copy_from_slice(&color.0);
                true
            }
            None => false,
        }
    }

    /// Byte range of one row segment of a rect already clipped to the bitmap.
    fn row_range(&self, rect: &Rect, row: i32) -> std::ops::Range<usize> {
        let start = ((rect.y + row) as usize * self.width as usize + rect.x as usize) * 4;
        start..start + rect.w as usize * 4
    }

    pub fn fill_rect(&mut self, rect: Rect, color: Rgba) {
        let Some(rect) = self.clip(rect) else { return };
        for row in 0..rect.h {
            let range = self.row_range(&rect, row);
            for px in self.data[range].as_chunks_mut::<4>().0 {
                *px = color.0;
            }
        }
    }

    /// A new bitmap with the pixels of `rect`; parts outside the bitmap are
    /// filled with `outside`.
    pub fn crop(&self, rect: Rect, outside: Rgba) -> Bitmap {
        let mut out = Bitmap::new(rect.w as u32, rect.h as u32, outside);
        if let Some(inside) = self.clip(rect) {
            let pixels = self.copy_rect(inside);
            out.write_rect(inside.offset(-rect.x, -rect.y), &pixels);
        }
        out
    }

    /// Composites one pixel over the bitmap ("source over").
    pub fn blend(&mut self, x: i32, y: i32, color: Rgba) -> bool {
        match self.index(x, y) {
            Some(i) => {
                let dst = Rgba(self.data[i..i + 4].try_into().unwrap());
                self.data[i..i + 4].copy_from_slice(&color.over(dst).0);
                true
            }
            None => false,
        }
    }

    /// Copies the pixels of a clipped rect into a new tightly packed buffer.
    pub fn copy_rect(&self, rect: Rect) -> Vec<u8> {
        let mut out = Vec::with_capacity(rect.area() * 4);
        for row in 0..rect.h {
            out.extend_from_slice(&self.data[self.row_range(&rect, row)]);
        }
        out
    }

    /// Swaps the pixels of a clipped rect with `buffer` (as produced by
    /// `copy_rect` for the same rect). Afterwards `buffer` holds the old pixels.
    pub fn swap_rect(&mut self, rect: Rect, buffer: &mut [u8]) {
        assert_eq!(buffer.len(), rect.area() * 4, "buffer does not match rect");
        let row_bytes = rect.w as usize * 4;
        for row in 0..rect.h {
            let range = self.row_range(&rect, row);
            let start = row as usize * row_bytes;
            self.data[range].swap_with_slice(&mut buffer[start..start + row_bytes]);
        }
    }

    /// Writes a tightly packed buffer (as produced by `copy_rect`) into a
    /// clipped rect.
    pub fn write_rect(&mut self, rect: Rect, buffer: &[u8]) {
        assert_eq!(buffer.len(), rect.area() * 4, "buffer does not match rect");
        let row_bytes = rect.w as usize * 4;
        for row in 0..rect.h {
            let range = self.row_range(&rect, row);
            let start = row as usize * row_bytes;
            self.data[range].copy_from_slice(&buffer[start..start + row_bytes]);
        }
    }

    /// Draws `src` stretched to `dest` (nearest neighbor), replacing the
    /// pixels there. Transparent pixels and those in the `skip` color leave
    /// what was below. It runs on every frame of a dragged selection, so it
    /// works on whole rows, and only on the part inside the bitmap.
    pub fn draw_scaled(&mut self, src: &Bitmap, dest: Rect, skip: Option<Rgba>) {
        let Some(shown) = self.clip(dest) else { return };
        if src.width == 0 || src.height == 0 {
            return;
        }
        let source = |i: i32, from: u32, to: i32| (i as i64 * from as i64 / to as i64) as usize;
        let columns: Vec<usize> = (shown.x - dest.x..shown.right() - dest.x)
            .map(|x| source(x, src.width, dest.w))
            .collect();
        let same_width = src.width as i32 == dest.w;
        // Without a color to skip, a transparent one changes nothing.
        let skip = skip.unwrap_or(Rgba::TRANSPARENT).0;
        let put = |d: &mut [u8; 4], s: &[u8; 4]| {
            if s[3] != 0 && *s != skip {
                *d = *s;
            }
        };
        for row in 0..shown.h {
            let sy = source(shown.y + row - dest.y, src.height, dest.h);
            let start = sy * src.width as usize * 4;
            let line = src.data[start..start + src.width as usize * 4]
                .as_chunks::<4>()
                .0;
            let range = self.row_range(&shown, row);
            let out = self.data[range].as_chunks_mut::<4>().0;
            if same_width {
                for (d, s) in out.iter_mut().zip(&line[columns[0]..]) {
                    put(d, s);
                }
            } else {
                for (d, &x) in out.iter_mut().zip(&columns) {
                    put(d, &line[x]);
                }
            }
        }
    }

    /// Removes `amounts` (one byte per pixel) from the pixels of row `y`
    /// starting at `x`; the range must be inside the bitmap.
    pub fn cut_row(&mut self, x: i32, y: i32, amounts: &[u8]) {
        let start = (y as usize * self.width as usize + x as usize) * 4;
        let row = &mut self.data[start..start + amounts.len() * 4];
        for (px, &amount) in row.as_chunks_mut::<4>().0.iter_mut().zip(amounts) {
            if amount > 0 {
                *px = Rgba(*px).cut(amount).0;
            }
        }
    }

    /// Composites `src` over `self` inside `rect`. Both bitmaps must have the
    /// same size.
    pub fn blend_from(&mut self, src: &Bitmap, rect: Rect) {
        assert_eq!(
            (self.width, self.height),
            (src.width, src.height),
            "blend_from needs bitmaps of the same size"
        );
        let Some(rect) = self.clip(rect) else { return };
        for row in 0..rect.h {
            let range = self.row_range(&rect, row);
            let src_row = src.data[range.clone()].as_chunks::<4>().0;
            let dst_row = self.data[range].as_chunks_mut::<4>().0;
            for (d, s) in dst_row.iter_mut().zip(src_row) {
                *d = Rgba(*s).over(Rgba(*d)).0;
            }
        }
    }
}

#[cfg(test)]
#[path = "bitmap_tests.rs"]
mod tests;
