import { brush, newCanvas } from './picture.ts'
import { measure, type Look } from './quality.ts'
import type { Shot } from './source.ts'
import { CameraPath, PATH_SIZE } from './sweep/path.ts'
import type { SmallCopy } from './track/index.ts'

/** Long side of the small colour copy. */
const COPY_SIZE = 480

/** Makes small copies of pictures, always on the same two canvases. */
export class SmallCopies {
  private readonly copy = brush(newCanvas(1, 1), true)
  private readonly square = brush(newCanvas(PATH_SIZE, PATH_SIZE), true)

  take(source: CanvasImageSource, w: number, h: number): Look & { copy: SmallCopy; square: Uint8ClampedArray } {
    const { canvas } = this.copy
    const k = COPY_SIZE / Math.max(w, h)
    const width = Math.round(w * k)
    const height = Math.round(h * k)
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    this.copy.drawImage(source, 0, 0, width, height)
    this.square.drawImage(canvas, 0, 0, PATH_SIZE, PATH_SIZE)

    const rgba = this.copy.getImageData(0, 0, width, height).data
    const rgb = new Uint8Array(width * height * 3)
    for (let i = 0, j = 0; i < rgb.length; i += 3, j += 4) {
      rgb[i] = rgba[j]!
      rgb[i + 1] = rgba[j + 1]!
      rgb[i + 2] = rgba[j + 2]!
    }
    return {
      ...measure(rgba, width, height),
      copy: { w: width, h: height, rgb },
      square: this.square.getImageData(0, 0, PATH_SIZE, PATH_SIZE).data,
    }
  }
}

/** Follows the camera through a recording or a video with small copies of the pictures. */
export class Follower {
  private readonly copies = new SmallCopies()
  private readonly path = new CameraPath()

  get lost(): number {
    return this.path.lost
  }

  add(source: CanvasImageSource, w: number, h: number, t: number): Shot {
    const { square, ...look } = this.copies.take(source, w, h)
    return { ...this.path.add(square), ...look, t }
  }
}
