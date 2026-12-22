/**
 * Small line icons for the ribbon, drawn here (no third-party icon files).
 * 20 × 20, `currentColor` strokes.
 */
import type { ReactNode } from 'react'

function Svg({ children, size = 20 }: { children: ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  )
}

const glyphs = {
  pencil: (
    <Svg>
      <path d="M13.5 3.5l3 3L7 16l-4 1 1-4z" />
      <path d="M11.5 5.5l3 3" />
    </Svg>
  ),
  fill: (
    <Svg>
      <path d="M4 9l6-6 6 6-6 6z" />
      <path d="M4 9h12" />
      <path d="M16.5 12.5c0 1.5 1.5 2.5 1.5 3.5a1.5 1.5 0 0 1-3 0c0-1 1.5-2 1.5-3.5z" fill="currentColor" />
    </Svg>
  ),
  text: (
    <Svg>
      <path d="M4 5V3.5h12V5M10 3.5v13M7.5 16.5h5" />
    </Svg>
  ),
  eraser: (
    <Svg>
      <path d="M3 13l7-7 6 6-4 4H6z" />
      <path d="M7 9l6 6M9 16.5h8" />
    </Svg>
  ),
  picker: (
    <Svg>
      {/* An eyedropper with a solid bulb and a drop, so it doesn't look like the pencil. */}
      <g transform="rotate(45 10 10) translate(0 -.8)">
        <rect x="7.4" y="0.2" width="5.2" height="6.6" rx="2.6" fill="currentColor" />
        <path d="M6 7.6h8" strokeWidth="2" />
        <path d="M8 8.6v5.2l2 2.4 2-2.4V8.6" />
      </g>
      <path d="M3.2 14.6c0 1 1.2 1.7 1.2 2.7a1.3 1.3 0 0 1-2.5 0c0-1 1.3-1.7 1.3-2.7z" fill="#0078d4" stroke="#0078d4" strokeWidth=".8" />
    </Svg>
  ),
  magnifier: (
    <Svg>
      <circle cx="8.5" cy="8.5" r="5" />
      <path d="M12.5 12.5L17 17" />
    </Svg>
  ),
  line: (
    <Svg>
      <path d="M3.5 16.5l13-13" />
    </Svg>
  ),
  brush: (
    <Svg>
      <path d="M17 3c-3 2-6 5-8 8l1.5 1.5c3-2 6-5 8-8z" />
      <path d="M8.5 11.5c-2 0-3.5 1.5-3.5 3.5 0 1-1 1.5-2 1.5 2 1.5 6 1 6.5-2.5z" />
    </Svg>
  ),
  rectSelect: (
    <Svg>
      <rect x="3.5" y="4.5" width="13" height="11" strokeDasharray="2 2" />
    </Svg>
  ),
  freeSelect: (
    <Svg>
      <path d="M5 5c3-3 9-2 10 2s-2 4-1 7-6 3-8 0-4-6-1-9z" strokeDasharray="2 2" />
    </Svg>
  ),
  crop: (
    <Svg>
      <path d="M5.5 2.5v12h12M2.5 5.5h12v12" />
    </Svg>
  ),
  resize: (
    <Svg>
      <rect x="3" y="9" width="8" height="8" />
      <path d="M9 3h8v8M13 7l4-4M13 3h4v4" />
    </Svg>
  ),
  rotate: (
    <Svg>
      <rect x="4" y="8" width="9" height="9" />
      <path d="M10 3.5a6 6 0 0 1 6 6M14 8.5l2 1 1-2" />
    </Svg>
  ),
  paste: (
    <Svg>
      <rect x="4" y="4" width="10" height="13" rx="1" />
      <path d="M7 3h4v2.5H7z" />
      <rect x="9" y="9" width="8" height="9" fill="var(--panel)" />
    </Svg>
  ),
  cut: (
    <Svg>
      <circle cx="6" cy="15" r="2.2" />
      <circle cx="14" cy="15" r="2.2" />
      <path d="M7.5 13.5L14 3M12.5 13.5L6 3" />
    </Svg>
  ),
  copy: (
    <Svg>
      <rect x="3" y="3" width="10" height="11" rx="1" />
      <rect x="7" y="6" width="10" height="11" rx="1" fill="var(--panel)" />
    </Svg>
  ),
  undo: (
    <Svg>
      <path d="M7 5L3.5 8.5 7 12" />
      <path d="M3.5 8.5H12a4.5 4.5 0 0 1 0 9H9" />
    </Svg>
  ),
  redo: (
    <Svg>
      <path d="M13 5l3.5 3.5L13 12" />
      <path d="M16.5 8.5H8a4.5 4.5 0 0 0 0 9h3" />
    </Svg>
  ),
  save: (
    <Svg>
      <path d="M3.5 3.5h11l2 2v11h-13z" />
      <path d="M6.5 3.5v4h6v-4M6 16.5v-5h8v5" />
    </Svg>
  ),
  zoomIn: (
    <Svg>
      <circle cx="8.5" cy="8.5" r="5" />
      <path d="M12.5 12.5L17 17M6.5 8.5h4M8.5 6.5v4" />
    </Svg>
  ),
  zoomOut: (
    <Svg>
      <circle cx="8.5" cy="8.5" r="5" />
      <path d="M12.5 12.5L17 17M6.5 8.5h4" />
    </Svg>
  ),
  pointer: (
    <Svg size={16}>
      <path d="M10 2v16M2 10h16" />
    </Svg>
  ),
  selection: (
    <Svg size={16}>
      <rect x="3" y="4" width="14" height="12" strokeDasharray="2 2" />
    </Svg>
  ),
  imageSize: (
    <Svg size={16}>
      <rect x="3" y="4" width="14" height="12" />
      <path d="M3 13l4-4 3 3 2-2 5 5" />
    </Svg>
  ),
}

export type IconName = keyof typeof glyphs

/** A ribbon or status bar icon by name. */
export function Icon({ name }: { name: IconName }) {
  return glyphs[name]
}
