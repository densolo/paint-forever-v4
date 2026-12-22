import type { Engine } from './engine'

/**
 * Draws an engine's two layers onto two stacked canvases: the committed
 * image below, the transparent preview above (the browser composites them).
 *
 * Each animation frame it compares the engine's version and, on a change,
 * puts only the dirty rectangle of each layer. When the image size changes
 * (crop, rotate, resize), it resizes both canvases and redraws them whole.
 * It never changes the drawing. While a tool draws with the transparent color,
 * the image canvas shows the image with the hole it is making.
 */
export class Renderer {
  private frame = 0
  private lastVersion = -1
  private readonly engine: Engine
  private readonly image: CanvasRenderingContext2D
  private readonly preview: CanvasRenderingContext2D

  constructor(engine: Engine, image: CanvasRenderingContext2D, preview: CanvasRenderingContext2D) {
    this.engine = engine
    this.image = image
    this.preview = preview
  }

  start(): void {
    this.lastVersion = -1 // the first frame draws everything
    this.frame = requestAnimationFrame(this.draw)
  }

  stop(): void {
    cancelAnimationFrame(this.frame)
  }

  private readonly draw = (): void => {
    const version = this.engine.version()
    if (version !== this.lastVersion) {
      const { width, height } = this.engine
      let full = this.lastVersion === -1
      if (this.image.canvas.width !== width || this.image.canvas.height !== height) {
        for (const ctx of [this.image, this.preview]) {
          ctx.canvas.width = width
          ctx.canvas.height = height
        }
        full = true
      }
      this.lastVersion = version
      const dirty = this.engine.takeDirty()
      const rect = full ? { x: 0, y: 0, w: width, h: height } : dirty
      if (rect) {
        const { x, y, w, h } = rect
        const cut = this.engine.cutPixels(rect)
        if (cut) this.image.putImageData(new ImageData(new Uint8ClampedArray(cut), w, h), x, y)
        else this.image.putImageData(this.engine.layerImageData('image'), 0, 0, x, y, w, h)
        this.preview.putImageData(this.engine.layerImageData('preview'), 0, 0, x, y, w, h)
      }
    }
    this.frame = requestAnimationFrame(this.draw)
  }
}
