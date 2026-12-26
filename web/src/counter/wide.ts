import type { Box } from './geometry.ts'
import { brush, newCanvas, type Part } from './picture.ts'
import type { Aligned } from './sweep/join.ts'

/** Points across the sweep in the wide picture. */
const WIDE_SIZE = 900
const BEHIND = '#2a1508'

/** Where everything goes in the wide picture. Without canvases, so it can be checked. */
export interface WideLayout {
  width: number
  height: number
  /** What each view shows of itself (`from`), and where that goes (`to`). null: nothing of this view is shown. */
  strips: ({ from: Part; to: Part } | null)[]
  /** From a box in the whole sweep to points of the wide picture. */
  place(box: Box): Box
  /** The same as parts (0 to 1) of the wide picture. */
  parts(box: Box): Box
}

/**
 * Every view fills the strip that it was counted in. w, h: size of one view.
 * tall: the phone moved up or down, so the way of the sweep runs down the picture.
 */
export function layOut({ places, cuts }: Aligned, w: number, h: number, tall: boolean): WideLayout {
  const k = Math.min(1, WIDE_SIZE / (tall ? w : h))
  const W = w * k
  const H = h * k
  const start = places[0]!.x
  const long = places.at(-1)!.x - start + 1
  const top = Math.min(...places.map((p) => p.y))
  const across = Math.max(...places.map((p) => p.y)) - top + 1

  const strips = places.map((p, i) => {
    const from = Math.max(0, cuts[i]! - p.x)
    const part = Math.min(1, cuts[i + 1]! - p.x) - from
    if (part <= 0) return null
    // One point longer than needed, so that no line shows between two strips.
    return tall
      ? {
          from: { x: 0, y: from * h, w, h: part * h },
          to: { x: (p.y - top) * W, y: (p.x + from - start) * H, w: W, h: part * H + 1 },
        }
      : {
          from: { x: from * w, y: 0, w: part * w, h },
          to: { x: (p.x + from - start) * W, y: (p.y - top) * H, w: part * W + 1, h: H },
        }
  })
  const width = Math.round((tall ? across : long) * W)
  const height = Math.round((tall ? long : across) * H)
  const place = (box: Box): Box =>
    tall
      ? { x: (box.y - top) * W, y: (box.x - start) * H, w: box.h * W, h: box.w * H }
      : { x: (box.x - start) * W, y: (box.y - top) * H, w: box.w * W, h: box.h * H }
  const parts = (box: Box): Box => {
    const { x, y, w, h } = place(box)
    return { x: x / width, y: y / height, w: w / width, h: h / height }
  }
  return { width, height, strips, place, parts }
}

/** A hen that was counted in a picture that the wide picture does not show at that place. */
export interface OwnPicture {
  box: Box
  source: HTMLCanvasElement
  /** The hen in that picture, in points. */
  from: Part
}

export function drawWide(layout: WideLayout, views: HTMLCanvasElement[], own: OwnPicture[]): HTMLCanvasElement {
  const canvas = newCanvas(layout.width, layout.height)
  const b = brush(canvas)
  b.fillStyle = BEHIND
  b.fillRect(0, 0, canvas.width, canvas.height)
  layout.strips.forEach((strip, i) => {
    if (!strip) return
    const { from, to } = strip
    b.drawImage(views[i]!, from.x, from.y, from.w, from.h, to.x, to.y, to.w, to.h)
  })
  // Without this the person would see a dot on empty ground.
  for (const { box, source, from } of own) {
    const { x, y, w, h } = layout.place(box)
    b.save()
    b.beginPath()
    b.ellipse(x, y, w / 2, h / 2, 0, 0, 2 * Math.PI)
    b.clip()
    b.drawImage(source, from.x, from.y, from.w, from.h, x - w / 2, y - h / 2, w, h)
    b.restore()
  }
  return canvas
}
