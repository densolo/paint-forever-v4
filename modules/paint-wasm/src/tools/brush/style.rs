//! The brush styles, their sizes and textures.

use super::texture::{self, Texture};

/// The brush styles, in the order of Swift's `BrushCatalog`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BrushStyle {
    Brush,
    Calligraphy1,
    Calligraphy2,
    Airbrush,
    Oil,
    Crayon,
    Marker,
    NaturalPencil,
    Watercolor,
}

impl BrushStyle {
    pub const ALL: [BrushStyle; 9] = [
        BrushStyle::Brush,
        BrushStyle::Calligraphy1,
        BrushStyle::Calligraphy2,
        BrushStyle::Airbrush,
        BrushStyle::Oil,
        BrushStyle::Crayon,
        BrushStyle::Marker,
        BrushStyle::NaturalPencil,
        BrushStyle::Watercolor,
    ];

    /// The sizes the toolbar offers (Swift's `availableThicknesses`).
    pub fn thicknesses(self) -> &'static [u32] {
        match self {
            BrushStyle::Brush => &[1, 3, 5, 8],
            BrushStyle::Calligraphy1 | BrushStyle::Calligraphy2 => &[3, 5, 8, 10],
            BrushStyle::Airbrush => &[4, 8, 16, 24],
            BrushStyle::NaturalPencil => &[4, 6, 8, 10],
            BrushStyle::Oil | BrushStyle::Crayon | BrushStyle::Marker | BrushStyle::Watercolor => {
                &[8, 16, 30, 40]
            }
        }
    }

    pub(super) fn texture(self) -> Option<&'static Texture> {
        match self {
            BrushStyle::Oil => Some(texture::oil()),
            BrushStyle::Crayon => Some(texture::crayon()),
            BrushStyle::NaturalPencil => Some(texture::pencil()),
            _ => None,
        }
    }
}
