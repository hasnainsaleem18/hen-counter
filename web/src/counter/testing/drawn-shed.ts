import drawing from '../../../public/shed.svg?raw'
import type { Box } from '../geometry.ts'
import type { SmallCopy } from '../track/index.ts'

/** The drawn shed of the app as a place where a pretend phone can film. No real shed is used in tests. */

export interface DrawnHen extends Box {
  /** x, y, w and h are in points of the drawing. */
  colour: [number, number, number]
}

export const SHED = { w: 1800, h: 600 }

/** The same numbers every time, so that a test never fails by chance. */
export function randomFrom(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Every hen of public/shed.svg. Each is drawn in a square of 100 by 100, some with legs first. The body fills most of it. */
export function drawnHens(): DrawnHen[] {
  const hens = drawing.matchAll(
    /<g transform="translate\(([\d.-]+) ([\d.-]+)\) scale\((-?[\d.]+)(?: [\d.]+)?\)">(?:<path d="M41[^>]*>)?<path d="M17 27[^"]*" fill="#(\w{2})(\w{2})(\w{2})"/g,
  )
  return [...hens].map(([, x, y, scale, r, g, b]) => {
    const k = Number(scale)
    return {
      x: Number(x) + k * 58,
      y: Number(y) + Math.abs(k) * 48,
      w: Math.abs(k) * 82,
      h: Math.abs(k) * 70,
      colour: [parseInt(r!, 16), parseInt(g!, 16), parseInt(b!, 16)],
    }
  })
}

/** Paints a shed: patchy boards, and hens with feathers of their own, those in front last. */
export function paintShed(hens: DrawnHen[], seed = 1): SmallCopy {
  const { w, h } = SHED
  const random = randomFrom(seed)
  const rgb = new Uint8Array(w * h * 3)
  const cell = 12
  const across = Math.ceil(w / cell)
  const boards = Array.from({ length: across * Math.ceil(h / cell) }, () => (random() - 0.5) * 70)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const light = boards[Math.floor(y / cell) * across + Math.floor(x / cell)]!
      const o = 3 * (y * w + x)
      rgb[o] = 143 + light
      rgb[o + 1] = 165 + light
      rgb[o + 2] = 150 + light
    }
  }
  for (const hen of [...hens].sort((a, b) => a.y + a.h / 2 - b.y - b.h / 2)) {
    const feathers = Array.from({ length: 64 }, () => (random() - 0.5) * 60)
    for (let y = Math.max(0, Math.ceil(hen.y - hen.h / 2)); y < Math.min(h, hen.y + hen.h / 2); y++) {
      for (let x = Math.max(0, Math.ceil(hen.x - hen.w / 2)); x < Math.min(w, hen.x + hen.w / 2); x++) {
        const u = (x - hen.x) / hen.w
        const v = (y - hen.y) / hen.h
        if (u * u + v * v > 0.25) continue
        const light = feathers[Math.floor((v + 0.5) * 8) * 8 + Math.floor((u + 0.5) * 8)]!
        const o = 3 * (y * w + x)
        for (let c = 0; c < 3; c++) rgb[o + c] = Math.max(0, Math.min(255, hen.colour[c]! * 0.8 + 25 + light))
      }
    }
  }
  return { w, h, rgb }
}

/** What a camera sees that looks at `view` (in points of the drawing), as a picture of w by h points. */
export function film(shed: SmallCopy, view: Box, w: number, h: number): SmallCopy {
  const rgb = new Uint8Array(w * h * 3)
  const left = view.x - view.w / 2
  const top = view.y - view.h / 2
  for (let y = 0; y < h; y++) {
    const Y = Math.max(0, Math.min(shed.h - 1, Math.floor(top + ((y + 0.5) / h) * view.h)))
    for (let x = 0; x < w; x++) {
      const X = Math.max(0, Math.min(shed.w - 1, Math.floor(left + ((x + 0.5) / w) * view.w)))
      const from = 3 * (Y * shed.w + X)
      const to = 3 * (y * w + x)
      rgb[to] = shed.rgb[from]!
      rgb[to + 1] = shed.rgb[from + 1]!
      rgb[to + 2] = shed.rgb[from + 2]!
    }
  }
  return { w, h, rgb }
}

/** The way a canvas gives its points: four bytes for each. */
export function toRgba({ w, h, rgb }: SmallCopy, change = (value: number) => value): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(w * h * 4).fill(255)
  for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) rgba[4 * i + c] = change(rgb[3 * i + c]!)
  return rgba
}
