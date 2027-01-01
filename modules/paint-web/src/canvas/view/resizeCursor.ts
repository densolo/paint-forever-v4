/** The CSS resize pointer nearest to a direction (y down), for a line's end grips. */
export function resizeCursor(dx: number, dy: number): string {
  const eighths = Math.round(Math.atan2(dy, dx) / (Math.PI / 4))
  // Both ways along a direction are the same pointer.
  return ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'][(eighths + 4) % 4]
}
