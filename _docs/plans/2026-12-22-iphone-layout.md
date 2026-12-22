# Phone layout (iPhone, Android)

## Prompt
Make Paint Forever usable on phones while keeping the original MS Paint design as the app's identity: the ribbon stays at the top, the tools stay as they are, the color palette is reduced to a smaller grid, and the other groups become drop-down menu buttons.

(A first proposal, a tool bar at the bottom with panels, was turned down for that reason.)

## Context
- At 390 px (iPhone) the folded ribbon was cut off after Size: no colors, so only black could be used. The status bar text wrapped.
- The folded ribbon (Clipboard and Image as buttons) needs about 736 px.

## Design
Windows up to 743 px wide, on any device (`PHONE_WIDTH` in `Ribbon.tsx`, the same width in `App.css`), get the same Home tab folded once more:

- **Edit**: one large button with the Clipboard and Image groups in its popup.
- **Tools**: the same six buttons, a little larger.
- **Drawing**: Brushes, Shapes and Size as a stack of small menu buttons, like Cut / Copy in the full ribbon.
- **Colors**: Color 1 in front of Color 2 as overlapping squares, as in the classic Paint (tap one to pick it; a blue border marks it), and a 3 × 3 grid: the six most used colors (`QUICK_COLORS`), then a row with the two newest custom colors (at 320 px: four and one) and the color circle, which opens Edit colors.
- Popups open below the ribbon from the left edge, so they never leave the window; menu rows, shapes and swatches are larger.
- The status bar shows the tool's name and the zoom only.

`HomeTab` builds each group's content once and arranges it for the phone or for wider windows.

**Edit colors** is the app's own window (`EditColorsDialog.tsx`) on every platform: the full palette and custom colors, and two tabs: Grid (`COLOR_GRID`, 12 × 10) and Spectrum (a hue and saturation field, a luminosity bar, old and new color, and the color's code to copy, type or paste as HEX, RGB, HSL or HSV). A tap on any square picks it and closes the window. The system picker of Samsung's browser starts at black whatever the color is.

**New pictures** (`canvas/pictureSize.ts`): on a phone (the phone ribbon's width and touch, so not a narrow desktop window) a new picture fills the space under the ribbon at 50 % zoom, twice as many pixels as the screen has points. The first picture's size is kept in `sessionStorage`: a reload before the first save replays the call log on it. Below 100 % a phone scales the canvas smoothly (whole pixels make thin lines uneven). Existing pictures keep their size.

## Testing
`phone.spec.ts`: a new picture fits the screen, survives a reload in another window size, and File > New fits again.

`ribbon.spec.ts`: at 320, 360, 390, 430 and 743 px every button and every popup is inside the window, with wider text too; the short palette and the circle's window pick colors.

## Later
1. Share (`navigator.share`), which can save to Photos on an iPhone.
2. The text box with the on-screen keyboard; bigger grips (step 3 of the [touch plan](2026-12-20-touch.md)).
3. A phone held sideways: the ribbon takes a third of the height.
