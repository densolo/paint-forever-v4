//! The tool enum exported to JS.

use wasm_bindgen::prelude::*;

use crate::tools::ToolId;

/// Tools selectable from JS.
#[wasm_bindgen]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Tool {
    Dab = 0,
    Fill = 1,
}

impl From<Tool> for ToolId {
    fn from(tool: Tool) -> ToolId {
        match tool {
            Tool::Dab => ToolId::Dab,
            Tool::Fill => ToolId::Fill,
        }
    }
}
