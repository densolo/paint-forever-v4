use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct Canvas {
    width: u32,
    height: u32,
    pixels: Vec<u8>,
}

#[wasm_bindgen]
impl Canvas {
    #[wasm_bindgen(constructor)]
    pub fn new(width: u32, height: u32) -> Canvas {
        console_error_panic_hook::set_once();
        let pixels = vec![255u8; (width * height * 4) as usize];
        Canvas {
            width,
            height,
            pixels,
        }
    }

    pub fn pixels_ptr(&self) -> *const u8 {
        self.pixels.as_ptr()
    }

    pub fn len(&self) -> usize {
        self.pixels.len()
    }

    pub fn is_empty(&self) -> bool {
        self.pixels.is_empty()
    }

    pub fn width(&self) -> u32 {
        self.width
    }

    pub fn height(&self) -> u32 {
        self.height
    }

    /// Draws a filled circle of the given radius centered at (x, y).
    pub fn stroke(&mut self, x: i32, y: i32, radius: i32, r: u8, g: u8, b: u8) {
        let r2 = radius * radius;
        for dy in -radius..=radius {
            for dx in -radius..=radius {
                if dx * dx + dy * dy > r2 {
                    continue;
                }
                let px = x + dx;
                let py = y + dy;
                self.set_pixel(px, py, r, g, b);
            }
        }
    }

    /// Flood-fills the region connected to (x, y) that shares its starting color.
    pub fn flood_fill(&mut self, x: i32, y: i32, r: u8, g: u8, b: u8) {
        let Some(target) = self.get_pixel(x, y) else {
            return;
        };
        let replacement = [r, g, b, 255];
        if target == replacement {
            return;
        }

        let mut stack = vec![(x, y)];
        while let Some((cx, cy)) = stack.pop() {
            if self.get_pixel(cx, cy) != Some(target) {
                continue;
            }
            self.write_pixel(cx, cy, replacement);
            stack.push((cx + 1, cy));
            stack.push((cx - 1, cy));
            stack.push((cx, cy + 1));
            stack.push((cx, cy - 1));
        }
    }

    fn set_pixel(&mut self, x: i32, y: i32, r: u8, g: u8, b: u8) {
        self.write_pixel(x, y, [r, g, b, 255]);
    }

    fn write_pixel(&mut self, x: i32, y: i32, color: [u8; 4]) {
        let Some(idx) = self.pixel_index(x, y) else {
            return;
        };
        self.pixels[idx..idx + 4].copy_from_slice(&color);
    }

    fn get_pixel(&self, x: i32, y: i32) -> Option<[u8; 4]> {
        let idx = self.pixel_index(x, y)?;
        Some([
            self.pixels[idx],
            self.pixels[idx + 1],
            self.pixels[idx + 2],
            self.pixels[idx + 3],
        ])
    }

    fn pixel_index(&self, x: i32, y: i32) -> Option<usize> {
        if x < 0 || y < 0 || x as u32 >= self.width || y as u32 >= self.height {
            return None;
        }
        Some(((y as u32 * self.width + x as u32) * 4) as usize)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stroke_paints_center_pixel() {
        let mut canvas = Canvas::new(10, 10);
        canvas.stroke(5, 5, 2, 255, 0, 0);
        assert_eq!(canvas.get_pixel(5, 5), Some([255, 0, 0, 255]));
    }

    #[test]
    fn flood_fill_replaces_connected_region() {
        let mut canvas = Canvas::new(4, 4);
        canvas.flood_fill(0, 0, 0, 0, 255);
        assert_eq!(canvas.get_pixel(3, 3), Some([0, 0, 255, 255]));
    }
}
