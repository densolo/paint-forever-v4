//! The tool, brush and rotation enums exported to JS.

use wasm_bindgen::prelude::*;

use crate::ops::Rotation as CoreRotation;
use crate::tools::{BrushStyle, ToolId};

/// Tools selectable from JS.
#[wasm_bindgen]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Tool {
    Pencil = 0,
    Fill = 1,
    Eraser = 2,
    Picker = 3,
    Line = 4,
    RectSelect = 5,
    FreeSelect = 6,
    Brush = 7,
    /// Zoom and text: handled by the web layer.
    None = 8,
}

impl From<Tool> for ToolId {
    fn from(tool: Tool) -> ToolId {
        match tool {
            Tool::Pencil => ToolId::Pencil,
            Tool::Fill => ToolId::Fill,
            Tool::Eraser => ToolId::Eraser,
            Tool::Picker => ToolId::Picker,
            Tool::Line => ToolId::Line,
            Tool::RectSelect => ToolId::RectSelect,
            Tool::FreeSelect => ToolId::FreeSelect,
            Tool::Brush => ToolId::Brush,
            Tool::None => ToolId::None,
        }
    }
}

/// Brush styles, in the order of the Brushes menu.
#[wasm_bindgen]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Brush {
    Brush = 0,
    Calligraphy1 = 1,
    Calligraphy2 = 2,
    Airbrush = 3,
    Oil = 4,
    Crayon = 5,
    Marker = 6,
    NaturalPencil = 7,
    Watercolor = 8,
}

impl From<Brush> for BrushStyle {
    fn from(brush: Brush) -> BrushStyle {
        BrushStyle::ALL[brush as usize]
    }
}

/// The items of the Rotate menu.
#[wasm_bindgen]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Rotation {
    Right = 0,
    Left = 1,
    Half = 2,
    FlipVertical = 3,
    FlipHorizontal = 4,
}

impl From<Rotation> for CoreRotation {
    fn from(r: Rotation) -> CoreRotation {
        match r {
            Rotation::Right => CoreRotation::Right,
            Rotation::Left => CoreRotation::Left,
            Rotation::Half => CoreRotation::Half,
            Rotation::FlipVertical => CoreRotation::FlipVertical,
            Rotation::FlipHorizontal => CoreRotation::FlipHorizontal,
        }
    }
}

/// The sizes a brush style offers, for the Size menu.
#[wasm_bindgen]
pub fn brush_thicknesses(brush: Brush) -> Vec<u32> {
    BrushStyle::from(brush).thicknesses().to_vec()
}
