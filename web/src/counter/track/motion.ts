import type { Box } from '../geometry.ts'
import { findAgain, type Found, type SmallCopy } from './match.ts'

/** What the counter found in one picture. `p` is how clear it was, 0 to 1. */
export interface Mark extends Box {
  p: number
}

/** One picture of a sweep. */
export interface Frame extends SmallCopy {
  /** Where the camera was, in picture widths and heights. */
  x: number
  y: number
  hens: Mark[]
  /** Only for the pictures that are shown, because eggs are looked for in those only. */
  eggs?: Mark[]
}

export type Place = [x: number, y: number]

/** Where a place of one picture is in another one. `h` is the height of the hen there: near and far hens move differently. */
export type Follow = (x: number, y: number, h: number) => Place

/** From one picture to the next one. */
export interface Step {
  follow: Follow
  /** Where each hen of the picture was found again, by its number in `hens`. */
  found: (Found | null)[]
}

/** How far something moved, with how much it is trusted. */
export interface Moved {
  x: number
  y: number
  dx: number
  dy: number
  weight: number
}

/** The same, for a hen of height `h`. */
export interface HenMoved extends Moved {
  h: number
}

/** A movement that changes evenly over the picture: for x and for y a start, and what x and y add to it. */
type Line = [start: number, byX: number, byY: number]
export type Drift = [x: Line, y: Line]

/** Hens fainter than this are too unclear to follow. */
export const FAINTEST = 0.08

interface GreyCopy {
  w: number
  h: number
  grey: Float32Array
}

/** A very small grey copy without its slow changes of light. */
function shrink(copy: SmallCopy, longSide = 64): GreyCopy {
  const k = Math.max(copy.w, copy.h) / longSide
  const w = Math.round(copy.w / k)
  const h = Math.round(copy.h / k)
  const grey = new Float32Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0
      let n = 0
      const y0 = Math.floor(y * k)
      const y1 = Math.min(copy.h, Math.floor((y + 1) * k))
      const x0 = Math.floor(x * k)
      const x1 = Math.min(copy.w, Math.floor((x + 1) * k))
      for (let v = y0; v < y1; v += 2) {
        for (let u = x0; u < x1; u += 2) {
          const o = 3 * (v * copy.w + u)
          sum += 0.3 * copy.rgb[o]! + 0.59 * copy.rgb[o + 1]! + 0.11 * copy.rgb[o + 2]!
          n++
        }
      }
      grey[y * w + x] = sum / n
    }
  }

  const flat = new Float32Array(w * h)
  const around = 4
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0
      let n = 0
      for (let v = Math.max(0, y - around); v <= Math.min(h - 1, y + around); v++) {
        for (let u = Math.max(0, x - around); u <= Math.min(w - 1, x + around); u++) {
          sum += grey[v * w + u]!
          n++
        }
      }
      flat[y * w + x] = grey[y * w + x]! - sum / n
    }
  }
  return { w, h, grey: flat }
}

/** How far everything moved from `a` to `b`, in parts of the picture. Tries every shift up to half a picture. */
function wholeShift(a: GreyCopy, b: GreyCopy): { dx: number; dy: number } {
  const { w, h } = a
  const at = (dx: number, dy: number): number => {
    let ab = 0
    let aa = 0
    let bb = 0
    let n = 0
    const x0 = Math.max(0, -dx)
    const x1 = Math.min(w, w - dx)
    const y0 = Math.max(0, -dy)
    const y1 = Math.min(h, h - dy)
    if ((x1 - x0) * (y1 - y0) < 0.3 * w * h) return -9
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const p = a.grey[y * w + x]!
        const q = b.grey[(y + dy) * w + x + dx]!
        ab += p * q
        aa += p * p
        bb += q * q
        n++
      }
    }
    return (ab / Math.sqrt(aa * bb + 1e-9)) * Math.pow(n / (w * h), 0.25)
  }

  let best = -9
  let bestX = 0
  let bestY = 0
  const mx = w >> 1
  const my = h >> 1
  for (let dy = -my; dy <= my; dy++) {
    for (let dx = -mx; dx <= mx; dx++) {
      const score = at(dx, dy)
      if (score > best) {
        best = score
        bestX = dx
        bestY = dy
      }
    }
  }
  // The true top lies between two points: take it from a curve through the best one and its neighbours.
  const between = (left: number, middle: number, right: number) => {
    const d = left - 2 * middle + right
    return d < 0 ? Math.max(-0.5, Math.min(0.5, (left - right) / (2 * d))) : 0
  }
  return {
    dx: (bestX + between(at(bestX - 1, bestY), best, at(bestX + 1, bestY))) / w,
    dy: (bestY + between(at(bestX, bestY - 1), best, at(bestX, bestY + 1))) / h,
  }
}

/** The even movement that fits most of `moves`. Hens that walk on their own lose their say in a few rounds. */
export function fitDrift(moves: Moved[], usual: Place): Drift {
  const fit = (axis: 0 | 1): Line => {
    const far = (m: Moved) => (axis ? m.dy : m.dx)
    let weights = moves.map((m) => m.weight)
    const r: Line = [usual[axis], 0, 0]
    for (let round = 0; round < 8; round++) {
      const A = [
        [1e-6, 0, 0],
        [0, 0, 0],
        [0, 0, 0],
      ]
      const B = [0, 0, 0]
      let total = 0
      moves.forEach((m, i) => {
        const v = [1, m.x - 0.5, m.y - 0.5]
        const weight = weights[i]!
        total += weight
        for (let p = 0; p < 3; p++) {
          B[p]! += weight * v[p]! * far(m)
          for (let q = 0; q < 3; q++) A[p]![q]! += weight * v[p]! * v[q]!
        }
      })
      if (total < 1) return [usual[axis], 0, 0]
      // Few hens on one side must not tilt the whole picture.
      A[1]![1]! += 0.01 * total
      A[2]![2]! += 0.01 * total

      const M = A.map((row, i) => [...row, B[i]!])
      for (let i = 0; i < 3; i++) {
        for (let j = i + 1; j < 3; j++) {
          const f = M[j]![i]! / M[i]![i]!
          for (let k = i; k < 4; k++) M[j]![k]! -= f * M[i]![k]!
        }
      }
      for (let i = 2; i >= 0; i--) {
        r[i] = M[i]![3]!
        for (let k = i + 1; k < 3; k++) r[i]! -= M[i]![k]! * r[k]!
        r[i]! /= M[i]![i]!
      }

      const errors = moves.map((m) => Math.abs(far(m) - r[0] - r[1] * (m.x - 0.5) - r[2] * (m.y - 0.5)))
      const usualError = Math.max(0.004, 1.5 * [...errors].sort((a, b) => a - b)[errors.length >> 1]!)
      weights = moves.map((m, i) => m.weight / (1 + (errors[i]! / usualError) ** 2))
    }
    return r
  }
  return [fit(0), fit(1)]
}

export function driftAt([a, b]: Drift, x: number, y: number): Place {
  return [a[0] + a[1] * (x - 0.5) + a[2] * (y - 0.5), b[0] + b[1] * (x - 0.5) + b[2] * (y - 0.5)]
}

type Vote = [dx: number, dy: number, weight: number]

/** The value in the middle when every vote counts with its weight. Sorts `votes`. */
function weightedMiddle(votes: Vote[], axis: 0 | 1): number {
  votes.sort((p, q) => p[axis] - q[axis])
  let total = 0
  for (const v of votes) total += v[2]
  let sum = 0
  for (const v of votes) {
    sum += v[2]
    if (sum >= total / 2) return v[axis]
  }
  return 0
}

/** The even movement, plus what the hens near that place and of about that size did on top of it (`extra`). */
export function followWith(drift: Drift, extra: HenMoved[]): Follow {
  return (x, y, h) => {
    const even = driftAt(drift, x, y)
    const votes: Vote[] = [[0, 0, 0.3]]
    for (const e of extra) {
      const far = ((e.x - x) / 0.15) ** 2 + ((e.y - y) / 0.12) ** 2 + (Math.log(e.h / h) / 0.5) ** 2
      if (far < 9) votes.push([e.dx, e.dy, Math.exp(-far / 2) * e.weight])
    }
    return [x + weightedMiddle(votes, 0) + even[0], y + weightedMiddle(votes, 1) + even[1]]
  }
}

/** How things moved from each picture to the next one. */
export function followSteps(frames: Frame[]): Step[] {
  if (!frames.length) return []
  const greys = frames.map((f) => shrink(f))
  const reach = 0.06 * Math.max(frames[0]!.w, frames[0]!.h)
  const steps: Step[] = []
  for (let i = 0; i + 1 < frames.length; i++) {
    const a = frames[i]!
    const b = frames[i + 1]!
    const whole = wholeShift(greys[i]!, greys[i + 1]!)

    const clearest = [...a.hens].sort((p, q) => q.p - p.p).slice(0, 40)
    const first = clearest.map((hen) => {
      const f = findAgain(a, b, hen, (hen.x + whole.dx) * a.w, (hen.y + whole.dy) * a.h, Math.round(reach), 0.05)
      return { x: hen.x, y: hen.y, dx: f.x - hen.x, dy: f.y - hen.y, weight: Math.max(0, f.alike - 0.3) }
    })
    const drift = fitDrift(
      first.filter((m) => m.weight > 0),
      [whole.dx, whole.dy],
    )

    const found = a.hens.map((hen) => {
      if (hen.p < FAINTEST) return null
      const even = driftAt(drift, hen.x, hen.y)
      return findAgain(a, b, hen, (hen.x + even[0]) * a.w, (hen.y + even[1]) * a.h, Math.round(reach / 2), 0.1)
    })
    const extra: HenMoved[] = []
    a.hens.forEach((hen, k) => {
      const f = found[k]
      if (!f || f.alike < 0.5) return
      const even = driftAt(drift, hen.x, hen.y)
      extra.push({
        x: hen.x,
        y: hen.y,
        h: hen.h,
        dx: f.x - hen.x - even[0],
        dy: f.y - hen.y - even[1],
        weight: f.alike - 0.3,
      })
    })
    steps.push({ follow: followWith(drift, extra), found })
  }
  return steps
}
