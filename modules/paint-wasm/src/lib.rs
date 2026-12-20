//! paint-wasm: the pixel core of Paint Forever.
//!
//! Everything except `wasm_api` is plain Rust, compiled and tested natively.
//! See `_docs/plans/2026-12-19-core-design.md` for the design.

pub mod bitmap;
pub mod color;
pub mod document;
pub mod geom;
pub mod layer;
pub mod ops;
pub mod patch;
pub mod raster;
pub mod sample;
pub mod tools;
mod wasm_api;

pub use wasm_api::{brush_thicknesses, Brush, Editor, Patch, Rotation, Tool};
