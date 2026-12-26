import type { Box } from './geometry.ts'

/** Small helpers around canvases. Safari gives their memory back late, so whoever is done with one calls `free`. */

/** A quarter turn clockwise (1), upside down (2) or a quarter turn the other way (3). */
export type Turn = 0 | 1 | 2 | 3

export function newCanvas(w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas
}

/** read: the points are read back often, so keep them where that is quick. */
export function brush(canvas: HTMLCanvasElement, read = false): CanvasRenderingContext2D {
  const context = canvas.getContext('2d', { willReadFrequently: read })
  if (!context) throw new Error('No memory for another picture')
  return context
}

export function free(canvas: HTMLCanvasElement): void {
  canvas.width = 0
  canvas.height = 0
}

/** A piece of a picture in points, from its top left corner. */
export interface Part {
  x: number
  y: number
  w: number
  h: number
}

/** A box as a piece of the picture that it is in. */
export function cutOut(box: Box, { width, height }: { width: number; height: number }): Part {
  return { x: (box.x - box.w / 2) * width, y: (box.y - box.h / 2) * height, w: box.w * width, h: box.h * height }
}

/** Copies a part of a picture, made smaller when its long side is over `longest`. */
export function copyPart(source: CanvasImageSource, part: Part, longest: number): HTMLCanvasElement {
  const k = Math.min(1, longest / Math.max(part.w, part.h))
  const canvas = newCanvas(Math.round(part.w * k), Math.round(part.h * k))
  brush(canvas).drawImage(source, part.x, part.y, part.w, part.h, 0, 0, canvas.width, canvas.height)
  return canvas
}

export function copyOf(source: CanvasImageSource, w: number, h: number, longest: number): HTMLCanvasElement {
  return copyPart(source, { x: 0, y: 0, w, h }, longest)
}

/** Gives a turned copy. The picture itself stays as it is. */
export function turned(picture: HTMLCanvasElement, turn: Turn): HTMLCanvasElement {
  const sideways = turn % 2 === 1
  const canvas = sideways ? newCanvas(picture.height, picture.width) : newCanvas(picture.width, picture.height)
  const b = brush(canvas)
  b.translate(canvas.width / 2, canvas.height / 2)
  b.rotate((turn * Math.PI) / 2)
  b.drawImage(picture, -picture.width / 2, -picture.height / 2)
  return canvas
}
