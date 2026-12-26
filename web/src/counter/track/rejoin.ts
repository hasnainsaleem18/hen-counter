import { clamp, iou } from '../geometry.ts'
import { colourDistance, type Clusters, type Colour, type SeenMark } from './groups.ts'
import { likeness, PATCH_LENGTH } from './match.ts'
import { driftAt, fitDrift, followWith, type Follow, type Frame, type Place, type Step } from './motion.ts'

/** A group of marks, seen as one hen. */
export interface Hen {
  /** The clearest mark of each picture, by picture number. */
  best: Map<number, SeenMark>
  /** How clear those marks are together, and the clearest one. */
  sum: number
  top: number
  colour: Colour
}

/** Two groups that are in more pictures together than this are two hens. */
const MOST_TOGETHER = 3
/** Groups that fit worse than this stay apart. */
const WORST_FIT = -2.5

function middle(values: number[]): number {
  return values.sort((a, b) => a - b)[values.length >> 1]!
}

export function describe(marks: SeenMark[]): Hen {
  const best = new Map<number, SeenMark>()
  for (const v of marks) {
    const old = best.get(v.frame)
    if (!old || old.p < v.p) best.set(v.frame, v)
  }
  let sum = 0
  for (const v of best.values()) sum += v.p
  const clearest = [...best.values()].sort((a, b) => b.p - a.p).slice(0, 9)
  const colour = ([0, 1, 2] as const).map((c) => middle(clearest.map((v) => v.colour[c]))) as Colour
  return { best, sum, top: clearest[0]!.p, colour }
}

/** Finds the way from any picture to any other one, also far apart ones. */
class Bridges {
  private readonly known = new Map<string, Follow>()

  constructor(private readonly steps: Step[]) {}

  /** `hens` are the ones known so far: those that are in both pictures show how everything moved. */
  between(hens: Hen[], from: number, to: number): Follow {
    const key = `${from}>${to}`
    let follow = this.known.get(key)
    if (!follow) this.known.set(key, (follow = this.fromHens(hens, from, to) ?? this.stepByStep(from, to)))
    return follow
  }

  private fromHens(hens: Hen[], from: number, to: number): Follow | null {
    const moves = []
    for (const { best } of hens) {
      const a = best.get(from)
      const b = best.get(to)
      if (a && b && best.size >= 3) {
        moves.push({ x: a.x, y: a.y, h: a.h, dx: b.x - a.x, dy: b.y - a.y, weight: Math.sqrt(a.p * b.p) })
      }
    }
    if (moves.length < 8) return null
    const drift = fitDrift(moves, [middle(moves.map((m) => m.dx)), middle(moves.map((m) => m.dy))])
    const extra = moves.map((m) => {
      const even = driftAt(drift, m.x, m.y)
      return { ...m, dx: m.dx - even[0], dy: m.dy - even[1] }
    })
    return followWith(drift, extra)
  }

  private stepByStep(from: number, to: number): Follow {
    const { steps } = this
    if (from < to) {
      return (x, y, h) => {
        let at: Place = [x, y]
        for (let k = from; k < to; k++) at = steps[k]!.follow(at[0], at[1], h)
        return at
      }
    }
    // Backwards: guess the place, see where it would go, and correct the guess.
    return (x, y, h) => {
      let at: Place = [x, y]
      for (let k = from - 1; k >= to; k--) {
        let guess = at
        for (let round = 0; round < 3; round++) {
          const goes = steps[k]!.follow(guess[0], guess[1], h)
          guess = [guess[0] + at[0] - goes[0], guess[1] + at[1] - goes[1]]
        }
        at = guess
      }
      return at
    }
  }
}

/** How far a place is from a mark, in box sizes. */
function missBy(place: Place, mark: SeenMark, w: number, h: number): number {
  return Math.max(Math.abs(place[0] - mark.x) / w, Math.abs(place[1] - mark.y) / h)
}

/**
 * How well two groups fit as one hen: the place at the moments where they are nearest in time, the size and the look.
 * Pictures that show both count against it. null: they cannot be the same.
 */
function fitAsOne(A: Hen, B: Hen, hens: Hen[], bridges: Bridges, light: number): number | null {
  let apart = 0
  const together = new Set<number>()
  for (const [frame, a] of A.best) {
    const b = B.best.get(frame)
    if (!b) continue
    together.add(frame)
    apart += Math.min(a.p, b.p) * (1 - iou(a, b))
  }
  if (together.size > MOST_TOGETHER) return null

  const pairs: [distance: number, a: SeenMark, b: SeenMark][] = []
  for (const a of A.best.values()) {
    if (together.has(a.frame)) continue
    for (const b of B.best.values()) {
      if (!together.has(b.frame)) pairs.push([Math.abs(a.frame - b.frame) - 0.5 * (a.p + b.p), a, b])
    }
  }
  if (!pairs.length) return null
  pairs.sort((p, q) => p[0] - q[0])

  const misses: number[] = []
  let alike = -1
  let sizes = 0
  for (const [, a, b] of pairs.slice(0, 5)) {
    const there = bridges.between(hens, a.frame, b.frame)
    const back = bridges.between(hens, b.frame, a.frame)
    const miss =
      (missBy(there(a.x, a.y, a.h), b, (a.w + b.w) / 2, (a.h + b.h) / 2) + missBy(back(b.x, b.y, b.h), a, a.w, a.h)) / 2
    if (!misses.length && miss > 1.5) return null
    misses.push(miss)
    alike = Math.max(alike, likeness(a.patch, b.patch, PATCH_LENGTH))
    sizes += Math.log((a.w * a.h) / b.w / b.h)
  }
  const size = Math.abs(sizes / misses.length)
  const miss = middle(misses)
  const colours = colourDistance(A.colour, B.colour, light)
  return (
    3 * (0.6 - miss) + clamp(0.02 * (50 - colours), -1.5, 0.7) + clamp(3 * (alike - 0.4), -1, 1.5) - 0.5 * size - apart
  )
}

/** Joins groups that are one hen with a gap in between, for example because another hen stood in front of it. */
export function rejoin({ marks, clusters, light }: Clusters, steps: Step[]): Hen[] {
  let hens = clusters.map((c) => describe(c.marks.map((id) => marks[id]!)))
  hens = hens.filter((h) => h.best.size >= 2 || h.sum >= 0.4)
  const bridges = new Bridges(steps)
  const fits: [fit: number, a: Hen, b: Hen][] = []
  const compare = (a: Hen, b: Hen) => {
    const fit = fitAsOne(a, b, hens, bridges, light)
    if (fit !== null && fit > WORST_FIT) fits.push([fit, a, b])
  }
  for (let i = 0; i < hens.length; i++) for (let j = i + 1; j < hens.length; j++) compare(hens[i]!, hens[j]!)

  const joined = new Set<Hen>()
  while (fits.length) {
    let k = 0
    for (let i = 1; i < fits.length; i++) if (fits[i]![0] > fits[k]![0]) k = i
    const [, a, b] = fits.splice(k, 1)[0]!
    if (joined.has(a) || joined.has(b)) continue
    joined.add(a)
    joined.add(b)
    const one = describe([...a.best.values(), ...b.best.values()])
    hens = hens.filter((h) => h !== a && h !== b)
    for (const h of hens) compare(one, h)
    hens.push(one)
  }
  return hens
}

/** The place where the hen is first seen must have been out of view for this many pictures ... */
const AWAY = 6
/** ... and in view for this many before that. */
const BEFORE = 4

/**
 * A place that was in view, then out of view for a while, then in view again:
 * a hen that is first seen there after the return is taken for one of the hens that were there before.
 */
export function cameBack(hen: Hen, frames: Frame[]): boolean {
  const first = Math.min(...hen.best.keys())
  const mark = hen.best.get(first)!
  const X = frames[first]!.x + mark.x
  const Y = frames[first]!.y + mark.y
  let before = 0
  let away = 0
  for (let k = first; k >= 0; k--) {
    const x = X - frames[k]!.x
    const y = Y - frames[k]!.y
    if (x > 0.08 && x < 0.92 && y > 0.05 && y < 0.95) {
      if (away >= AWAY) before++
    } else if (!before) away++
    else break
  }
  return before >= BEFORE
}
