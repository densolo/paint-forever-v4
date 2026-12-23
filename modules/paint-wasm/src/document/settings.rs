//! Colors, sizes and the active tool.

use super::Document;
use crate::pixels::color::Rgba;
use crate::tools::{make_tool, BrushStyle, ShapeKind, ShapePaint, Tool, ToolId};

impl Document {
    pub fn set_primary(&mut self, color: Rgba) {
        self.settings.primary = color;
        self.refresh_tool();
    }

    pub fn set_secondary(&mut self, color: Rgba) {
        self.settings.secondary = color;
        self.refresh_tool();
    }

    pub fn set_line_thickness(&mut self, thickness: u32) {
        self.settings.line_thickness = thickness.max(1);
        self.refresh_tool();
    }

    pub fn set_eraser_thickness(&mut self, thickness: u32) {
        self.settings.eraser_thickness = thickness.max(1);
    }

    pub fn set_brush_thickness(&mut self, thickness: u32) {
        self.settings.brush_thickness = thickness.max(1);
    }

    /// Selects a brush style. Like Swift's `setupBrush`, a size the style
    /// doesn't offer becomes the style's first size.
    pub fn set_brush(&mut self, style: BrushStyle) {
        self.settings.brush = style;
        if !style.thicknesses().contains(&self.settings.brush_thickness) {
            self.settings.brush_thickness = style.thicknesses()[0];
        }
    }

    /// Selects the shape the shape tool draws next. An editable shape is
    /// committed first, like a tool switch.
    pub fn set_shape(&mut self, kind: ShapeKind) {
        if self.tool_id == ToolId::Shape {
            self.settle();
        }
        self.settings.shape = kind;
    }

    /// The Outline and Fill menus; an editable shape follows them.
    pub fn set_shape_outline(&mut self, paint: ShapePaint) {
        self.settings.outline = paint;
        self.refresh_tool();
    }

    pub fn set_shape_fill(&mut self, paint: ShapePaint) {
        self.settings.fill = paint;
        self.refresh_tool();
    }

    /// Whether Shift is held. It takes effect on the next pointer event.
    pub fn set_shift(&mut self, on: bool) {
        self.settings.shift = on;
    }

    pub fn set_transparent_selection(&mut self, on: bool) {
        self.settings.transparent_selection = on;
        self.refresh_tool();
    }

    /// Image pixels per screen pixel (1 / zoom), for grip sizes.
    pub fn set_screen_scale(&mut self, scale: f64) {
        if scale.is_finite() && scale > 0.0 {
            self.settings.screen_scale = scale;
        }
    }

    /// Switches tools, committing the old tool's pending work first
    /// (Swift's `switchInstrument`). Selecting the active tool again also
    /// commits it.
    pub fn set_tool(&mut self, id: ToolId) {
        self.replace_tool(make_tool(id));
        self.tool_id = id;
    }

    /// Installs a tool instance directly (tests use tools the JS API can't
    /// select), with the same lifecycle as `set_tool`.
    #[cfg(test)]
    pub(crate) fn set_tool_instance(&mut self, tool: Box<dyn Tool>) {
        self.replace_tool(tool);
    }

    fn replace_tool(&mut self, tool: Box<dyn Tool>) {
        self.settle();
        self.tool.clean();
        self.preview.clear();
        self.collect_preview_damage();
        self.tool = tool;
        self.overlay_version = self.overlay_version.wrapping_add(1);
    }
}
