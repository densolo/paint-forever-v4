/**
 * The short reference that `paintForever.help()` returns: built into the code
 * (no fetch), a line per call, with details per topic (`help('shape')`).
 * `public/api.md` stays the full reference; keep both in step with
 * `agentApi.ts`.
 */

const OVERVIEW = `Paint Forever page API: window.paintForever (version 1)

Coordinates are image pixels, origin top-left; points are [x, y] or {x, y}.
Colors: #rrggbb, #rgb, a CSS color name, or transparent (clears the picture).
Each drawing call is one undo step.
A drawing call selects the tool it needs and puts the previous tool back;
color, size, outline and fill options change those settings like the ribbon.

Reading
  getState()                      size, tool, colors, sizes, selection, undo
  getPixel(x, y)                  [r, g, b, a]
  await getImage(region?)         PNG data URL of the image or {x, y, width, height}

Drawing
  pencil(points, {color, size})
  brush(points, {style, color, size})
  eraser(points, {size})
  line(x0, y0, x1, y1, {color, size})
  shape(kind, x, y, width, height, {outline, fill, size})
  fill(x, y, {color})
  text(x, y, text, {size, family, bold, italic, underline, color, background, width})
  await pasteImage(src, {x, y, width, height, keepSelected})

Selection and image
  select(x, y, width, height)   selectAll()   deleteSelection()   crop()
  rotate(kind)   resizeCanvas(width, height)   newImage(width, height)
  undo()   redo()

Details: help('brush'), help('shape'), help('text'), help('pasteImage'),
help('rotate'), help('getImage'), help('example'). Full docs: api.md next to this page`

const TOPICS: Record<string, string> = {
  brush: `brush(points, {style, color, size})
  style: brush, calligraphy-1, calligraphy-2, airbrush, oil, crayon, marker,
  natural-pencil, watercolor. Sizes snap to the brush's own sizes.
pencil(points, {color, size}): freehand, 1 px by default.
eraser(points, {size}): erases to Color 2 (white by default).`,
  shape: `shape(kind, x, y, width, height, {outline, fill, size})
  Draws the shape filling the box.
  kind: oval, rectangle, rounded-rectangle, triangle, right-triangle, diamond,
  pentagon, hexagon, arrow-right, arrow-left, arrow-up, arrow-down, star-4,
  star-5, star-6, callout-rounded, callout-oval, callout-cloud.
  outline: a color (sets Color 1) or false. fill: a color (sets Color 2) or
  false. Omitted: the current Outline / Fill setting (outline on, fill off).
line(x0, y0, x1, y1, {color, size}): straight line, both ends included.`,
  text: `text(x, y, text, {size, family, bold, italic, underline, color, background, width})
  The text box's top-left is at (x, y). "\\n" breaks lines; width wraps.
  Defaults: 16 px, Color 1 (not changed), transparent background.
  Returns the box {x, y, width, height}.`,
  pasteimage: `await pasteImage(src, {x, y, width, height, keepSelected})
  src: a URL (CORS permitting), a data URL or a Blob. Scaled to width/height
  if given (one keeps the aspect ratio). A paste larger than the canvas
  enlarges it. Committed unless keepSelected. Returns {x, y, width, height}.`,
  rotate: `rotate(kind): right, left, 180, flip-vertical, flip-horizontal.
  Rotates the selection if there is one, else the whole image.
select(x, y, width, height), selectAll(), deleteSelection() (to Color 2), crop().
resizeCanvas(width, height): content stays top-left, new area is white,
  or transparent if Color 2 is.
newImage(width, height): a new white image; clears the undo history.`,
  getimage: `await getImage(region?): the image (or region {x, y, width, height})
  as a PNG data URL. A floating, uncommitted selection isn't included.
getPixel(x, y): [r, g, b, a].
getState(): {width, height, tool, color1, color2, lineSize, brushSize,
  eraserSize, brush, shape, outline, fill, hasSelection, canUndo, canRedo}.`,
  example: `Annotate a screenshot:
  const pf = window.paintForever
  pf.newImage(1000, 600)
  await pf.pasteImage(screenshotUrl, { x: 0, y: 0, width: 1000 })
  pf.shape('rounded-rectangle', 80, 120, 300, 90, { outline: 'red', fill: false, size: 4 })
  pf.shape('arrow-left', 400, 140, 160, 50, { outline: false, fill: 'red' })
  pf.text(570, 145, 'Click here', { size: 28, bold: true, color: 'red' })
  const png = await pf.getImage()`,
}

/** The reference for `topic` (a call name such as `shape`), or the overview. */
export function helpText(topic?: string): string {
  if (!topic) return OVERVIEW
  const key = topic.toLowerCase().replace(/[^a-z]/g, '')
  const alias: Record<string, string> = { pencil: 'brush', eraser: 'brush', line: 'shape', select: 'rotate', selectall: 'rotate', crop: 'rotate', resizecanvas: 'rotate', newimage: 'rotate', deleteselection: 'rotate', getpixel: 'getimage', getstate: 'getimage', paste: 'pasteimage' }
  const text = TOPICS[key] ?? TOPICS[alias[key]]
  if (text) return text
  return `No help topic "${topic}". Topics: ${Object.keys(TOPICS).join(', ')}.\n\n${OVERVIEW}`
}
