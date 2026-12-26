/** A box around a hen or an egg. `x` and `y` are its middle. All four are parts (0 to 1) of a picture. */
export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** The area that two boxes have in common. */
export function sharedArea(a: Box, b: Box): number {
  const w = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2)
  const h = Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2)
  return w > 0 && h > 0 ? w * h : 0
}

/** The area of the smaller box. */
export function smallerArea(a: Box, b: Box): number {
  return Math.min(a.w * a.h, b.w * b.h)
}

/** How well two boxes cover each other: 0 not at all, 1 the same box. */
export function iou(a: Box, b: Box): number {
  const both = sharedArea(a, b)
  return both > 0 ? both / (a.w * a.h + b.w * b.h - both) : 0
}

/** How much of the smaller box lies inside the other one, 0 to 1. */
export function inside(a: Box, b: Box): number {
  const both = sharedArea(a, b)
  return both > 0 ? both / smallerArea(a, b) : 0
}

export function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value))
}

/** For a phone that moved up or down: everything after this can work as if it moved sideways. */
export function swapAxes<T extends Box>(box: T): T {
  return { ...box, x: box.y, y: box.x, w: box.h, h: box.w }
}
