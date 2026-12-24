# Paint Forever page API (`window.paintForever`)

Paint Forever (https://paint-forever.dc8.app) is a simple paint program in the browser. Code running in the page (an AI agent with a JavaScript tool, a Playwright script, the browser console) can draw with `window.paintForever` instead of clicking and dragging.

- Every call acts like the UI: the result appears on screen, each drawing call is **one undo step**, and the drawing is saved for the tab (it survives a reload).
- Coordinates are **image pixels**, origin at the **top-left**. Points are `[x, y]` or `{x, y}`.
- Colors are `#rrggbb`, `#rgb`, an opaque CSS color name (`red`), or `transparent`: drawing with it clears the picture (`fill(0, 0, { color: 'transparent' })` on a new image gives a transparent one). Text can't be transparent.
- A drawing call selects the tool it needs and puts the previous tool back afterwards. `color`, `size`, `outline` and `fill` options change those settings, as picking them in the ribbon would.
- Bad arguments throw an `Error` saying what was expected.
- API version: `paintForever.version` (currently 1).

## Reading

| Call | Returns |
|---|---|
| `getState()` | `{ width, height, tool, color1, color2, lineSize, brushSize, eraserSize, brush, shape, outline, fill, hasSelection, canUndo, canRedo }` |
| `getPixel(x, y)` | `[r, g, b, a]` |
| `await getImage(region?)` | The image, or `{ x, y, width, height }` of it, as a PNG data URL. A floating (uncommitted) selection isn't included. |
| `help(topic?)` | A short plain-text reference; `help('shape')` and other call names give details. |

## Drawing

| Call | Does |
|---|---|
| `pencil(points, { color?, size? })` | Freehand pencil stroke through the points (1 px by default). |
| `brush(points, { style?, color?, size? })` | Brush stroke. `style`: `brush`, `calligraphy-1`, `calligraphy-2`, `airbrush`, `oil`, `crayon`, `marker`, `natural-pencil`, `watercolor`. Sizes snap to the brush's sizes. |
| `eraser(points, { size? })` | Erases along the points to Color 2 (white by default). |
| `line(x0, y0, x1, y1, { color?, size? })` | Straight line, both ends included. |
| `shape(kind, x, y, width, height, { outline?, fill?, size? })` | A shape filling the box. `outline`: a color (sets Color 1) or `false`; `fill`: a color (sets Color 2) or `false`; omitted means the current Outline / Fill setting (outline on, fill off by default). `kind`: `oval`, `rectangle`, `rounded-rectangle`, `triangle`, `right-triangle`, `diamond`, `pentagon`, `hexagon`, `arrow-right`, `arrow-left`, `arrow-up`, `arrow-down`, `star-4`, `star-5`, `star-6`, `callout-rounded`, `callout-oval`, `callout-cloud`. |
| `fill(x, y, { color? })` | Flood fill of the same-color area around the point (exact color match). |
| `text(x, y, text, { size?, family?, bold?, italic?, underline?, color?, background?, width? })` | Text with its box's top-left at (x, y); `\n` breaks lines, `width` wraps. Default 16 px, Color 1, transparent background. Returns the box `{ x, y, width, height }`. |
| `await pasteImage(src, { x?, y?, width?, height?, keepSelected? })` | Pastes an image from a URL (CORS permitting), a data URL or a `Blob`, scaled to `width` / `height` if given (one keeps the aspect ratio). A paste larger than the canvas enlarges it. Committed unless `keepSelected`. Returns where it went. |

## Selection and image

| Call | Does |
|---|---|
| `select(x, y, width, height)` | Selects a rectangle (the selection tool stays selected). |
| `selectAll()` | Selects the whole image. |
| `deleteSelection()` | Clears the selection to Color 2. |
| `crop()` | Crops the image to the selection. |
| `rotate(kind)` | `right`, `left`, `180`, `flip-vertical`, `flip-horizontal`: the selection if there is one, else the image. |
| `resizeCanvas(width, height)` | New canvas size; content stays at the top-left, new area is white, or transparent if Color 2 is. |
| `newImage(width?, height?)` | A new white image. **Clears the undo history.** |
| `undo()`, `redo()` | One step back or forward. |

## Example: annotate a screenshot

```js
const pf = window.paintForever
pf.newImage(1200, 800)
const placed = await pf.pasteImage(screenshotDataUrl, { width: 1000 })
pf.shape('rectangle', 600, 300, 220, 90, { outline: '#e81123', fill: false, size: 4 })
pf.shape('arrow-left', 830, 320, 160, 50, { outline: false, fill: '#e81123' })
pf.text(1000, 320, 'Click here', { size: 28, bold: true, color: '#e81123' })
const png = await pf.getImage() // check the result
```

To put the result on the clipboard, the user can press Ctrl+A, Ctrl+C (Cmd on macOS) in the app.
