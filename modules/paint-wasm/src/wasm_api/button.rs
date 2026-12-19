//! Pointer button mapping from JS.

use crate::tools::Button;

/// Maps `PointerEvent.button`: 2 (right) paints with the secondary color,
/// everything else with the primary color.
pub(super) fn button_from_js(button: u8) -> Button {
    if button == 2 {
        Button::Secondary
    } else {
        Button::Primary
    }
}
