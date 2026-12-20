//! The JS API: a thin `wasm_bindgen` layer over `Document`.
//!
//! JS sends small actions and reads pixels through views on WASM memory
//! (`image_ptr` / `preview_ptr`, `byte_len` bytes each). The pointers stay
//! valid for the editor's lifetime, but `memory.grow()` detaches JS views,
//! so JS must build a fresh view on every read.

//! Every `#[wasm_bindgen]` item lives in this folder, one per file. These
//! types only convert between JS values and core types and forward to
//! `Document`; editing logic belongs in the core, where native tests reach it.

mod brush_sample;
mod button;
mod editor;
mod patch;
mod shape_outline;
mod tool;

pub use editor::Editor;
pub use patch::Patch;
pub use tool::{brush_thicknesses, Brush, Rotation, Tool};
