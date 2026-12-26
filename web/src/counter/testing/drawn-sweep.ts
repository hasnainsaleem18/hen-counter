import type { Box } from '../geometry.ts'
import type { Frame, Mark, SmallCopy } from '../track/index.ts'
import { film, randomFrom, SHED, type DrawnHen } from './drawn-shed.ts'

const VIEW = { w: 720, h: 540 }
const COPY = { w: 320, h: 240 }

export interface DrawnFrame extends Frame {
  /** Which hen each mark is on, -1 for a mark on no hen. */
  truth: number[]
  eggTruth: number[]
}

export interface Flaws {
  /** How often a hen that is in view is not marked, and how often it is marked twice. */
  missed: number
  twice: number
  /** Marks on nothing in each picture, all faint. */
  nothing: number
  /** How far off the boxes are, in parts of the box. */
  shaky: number
}

const USUAL_FLAWS: Flaws = { missed: 0.12, twice: 0.05, nothing: 2, shaky: 0.04 }

/** The box of a thing as the camera sees it, or null when its middle is out of view. Cut off at the border, like real marks. */
function boxInView(thing: Box, view: Box): Box | null {
  const x = (thing.x - view.x) / view.w + 0.5
  const y = (thing.y - view.y) / view.h + 0.5
  if (x < 0.02 || x > 0.98 || y < 0.02 || y > 0.98) return null
  const left = Math.max(0, x - thing.w / view.w / 2)
  const right = Math.min(1, x + thing.w / view.w / 2)
  const top = Math.max(0, y - thing.h / view.h / 2)
  const bottom = Math.min(1, y + thing.h / view.h / 2)
  return { x: (left + right) / 2, y: (top + bottom) / 2, w: right - left, h: bottom - top }
}

/**
 * Films the drawn shed. `way`: where the phone is for each picture, 0 (left end) to 1 (right end).
 * The marks have the flaws of a real model, and the phone shakes a little.
 */
export function drawnSweep(
  shed: SmallCopy,
  hens: DrawnHen[],
  way: number[],
  { eggs = [], flaws = USUAL_FLAWS, seed = 7 }: { eggs?: Box[]; flaws?: Partial<Flaws>; seed?: number } = {},
): DrawnFrame[] {
  const { missed, twice, nothing, shaky } = { ...USUAL_FLAWS, ...flaws }
  const random = randomFrom(seed)
  const off = (size: number) => (random() + random() - 1) * size
  const shake = (box: Box, p: number): Mark => ({
    x: box.x + off(shaky) * box.w,
    y: box.y + off(shaky) * box.h,
    w: box.w * (1 + off(shaky)),
    h: box.h * (1 + off(shaky)),
    p,
  })
  let start: Box | null = null
  return way.map((part, i) => {
    const view = {
      ...VIEW,
      x: VIEW.w / 2 + part * (SHED.w - VIEW.w),
      y: SHED.h / 2 + off(20),
    }
    start ??= view
    const marks: [Mark, number][] = []
    hens.forEach((hen, id) => {
      const box = boxInView(hen, view)
      if (!box || random() < missed) return
      const p = 0.45 + 0.5 * random()
      marks.push([shake(box, p), id])
      if (random() < twice) marks.push([shake(box, p * 0.6), id])
    })
    for (let n = 0; n < nothing; n++) {
      marks.push([{ x: random(), y: random(), w: 0.12, h: 0.12, p: 0.08 + 0.1 * random() }, -1])
    }
    // Eggs are looked for in a few pictures only.
    const seen = i % 4 === 1 ? eggs.map((egg, id) => [boxInView(egg, view), id] as const).filter(([box]) => box) : []
    return {
      ...film(shed, view, COPY.w, COPY.h),
      x: (view.x - start.x) / VIEW.w,
      y: (view.y - start.y) / VIEW.h,
      hens: marks.map(([mark]) => mark),
      truth: marks.map(([, id]) => id),
      eggs: i % 4 === 1 ? seen.map(([box]) => shake(box!, 0.7)) : undefined,
      eggTruth: seen.map(([, id]) => id),
    }
  })
}

/** Where the phone is when it goes from one place to another in n pictures. As people do, it waits a little at both. */
export function across(n: number, from = 0, to = 1): number[] {
  const wait = 6
  return Array.from({ length: n }, (_, i) => {
    const part = Math.max(0, Math.min(1, (i - wait) / (n - 1 - 2 * wait)))
    return from + (to - from) * part
  })
}
