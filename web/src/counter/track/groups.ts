import { clamp, inside, iou } from '../geometry.ts'
import { LinkQueue } from './link-queue.ts'
import { likeness, OUTSIDE, PATCH, PATCH_LENGTH, samplePatch, type SmallCopy } from './match.ts'
import { FAINTEST, type Frame, type Mark, type Place, type Step } from './motion.ts'

export type Colour = [red: number, green: number, blue: number]

/** One mark of one picture, with what is needed to compare it with marks of other pictures. */
export interface SeenMark extends Mark {
  id: number
  /** Number of the picture, and of the mark in that picture. */
  frame: number
  index: number
  patch: Float32Array
  colour: Colour
}

/** Marks that are taken for one hen. */
export interface Cluster {
  marks: number[]
  byFrame: Map<number, number[]>
  version: number
}

export interface Clusters {
  marks: SeenMark[]
  clusters: Cluster[]
  /** Colours are compared as if every sweep had the same light: multiply with this first. */
  light: number
}

/** A mark is compared with the marks of this many pictures after it. */
const PICTURES_AHEAD = 4
/** Two marks of one picture that cover each other this much are the same hen, marked twice. */
const SAME_BOX = 0.55
const SAME_BOX_INSIDE = 0.9
/** What it costs to put two marks of one picture together: the same hen marked twice, or two different hens. */
const COST_SAME_BOX = 4
const COST_TWO_HENS = 1e4

const PLACE_WEIGHT = 20
/** How likely it is, before looking, that none of the marks fits. */
const NONE_FITS = 1

type Links = Map<number, number>[]

export function colourDistance(a: Colour, b: Colour, light: number): number {
  return light * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}

function markedTwice(a: Mark, b: Mark): boolean {
  return iou(a, b) > SAME_BOX || inside(a, b) > SAME_BOX_INSIDE
}

/** Mean colour and brightness of the middle of a patch, where there is mostly hen and little ground. */
function lookOf(patch: Float32Array): { colour: Colour; brightness: number } {
  const sum: Colour = [0, 0, 0]
  let n = 0
  for (let j = 2; j < PATCH - 2; j++) {
    for (let k = 2; k < PATCH - 2; k++) {
      const t = 3 * (j * PATCH + k)
      if (patch[t] === OUTSIDE) continue
      sum[0] += patch[t]!
      sum[1] += patch[t + 1]!
      sum[2] += patch[t + 2]!
      n++
    }
  }
  const points = n || 1
  return {
    colour: [sum[0] / points, sum[1] / points, sum[2] / points],
    brightness: (sum[0] + sum[1] + sum[2]) / 3 / points,
  }
}

function patchOf(copy: SmallCopy, mark: Mark): Float32Array {
  const { w, h } = copy
  const out = new Float32Array(PATCH_LENGTH)
  return samplePatch(copy, mark.x * w, mark.y * h, mark.w * w * 0.9, mark.h * h * 0.9, PATCH, out)
}

interface Collected {
  marks: SeenMark[]
  byFrame: number[][]
  light: number
}

function collectMarks(frames: Frame[]): Collected {
  const marks: SeenMark[] = []
  const byFrame: number[][] = frames.map(() => [])
  let total = 0
  frames.forEach((f, frame) =>
    f.hens.forEach((hen, index) => {
      if (hen.p < FAINTEST) return
      const patch = patchOf(f, hen)
      const { colour, brightness } = lookOf(patch)
      byFrame[frame]!.push(marks.length)
      marks.push({ ...hen, id: marks.length, frame, index, patch, colour })
      total += brightness
    }),
  )
  return { marks, byFrame, light: 110 / (total / marks.length) }
}

type Pair = [a: SeenMark, b: SeenMark, score: number]

/** Every mark with the marks of the next pictures that lie where it should be by then. Grouped by first picture and distance. */
function comparePairs({ marks, byFrame, light }: Collected, frames: Frame[], steps: Step[]): Map<number, Pair[]> {
  const pairs = new Map<number, Pair[]>()
  for (const v of marks) {
    // Two guesses of where the hen is: moved with its surroundings, and where it was found again.
    let moved: Place = [v.x, v.y]
    let again: Place = moved
    for (let ahead = 1; ahead <= PICTURES_AHEAD && v.frame + ahead < frames.length; ahead++) {
      const { follow, found } = steps[v.frame + ahead - 1]!
      moved = follow(moved[0], moved[1], v.h)
      if (ahead === 1) {
        const f = found[v.index]
        again = f && f.alike > 0.4 ? [f.x, f.y] : moved
      } else again = follow(again[0], again[1], v.h)

      for (const id of byFrame[v.frame + ahead]!) {
        const u = marks[id]!
        if (Math.abs(u.x - moved[0]) > (u.w + v.w) / 2 || Math.abs(u.y - moved[1]) > (u.h + v.h) / 2) continue
        const cover =
          (iou({ x: moved[0], y: moved[1], w: v.w, h: v.h }, u) +
            iou({ x: again[0], y: again[1], w: v.w, h: v.h }, u)) /
          2
        if (cover < 0.08) continue
        const alike = likeness(v.patch, u.patch, PATCH_LENGTH)
        const colours = colourDistance(v.colour, u.colour, light)
        const score = PLACE_WEIGHT * Math.min(cover, 0.75) + clamp(5 * alike, -0.5, 4) - clamp(0.03 * colours, 0, 2)
        const key = v.frame * 8 + ahead
        if (!pairs.has(key)) pairs.set(key, [])
        pairs.get(key)!.push([v, u, score])
      }
    }
  }
  return pairs
}

function listUnder(map: Map<number, Pair[]>, key: number, pair: Pair): void {
  const list = map.get(key)
  if (list) list.push(pair)
  else map.set(key, [pair])
}

/** How strongly marks belong together. A mark that fits several others is less sure of each of them. */
function linkMarks(collected: Collected, frames: Frame[], steps: Step[]): Links {
  const links: Links = collected.marks.map(() => new Map())
  const add = (a: number, b: number, score: number) => {
    links[a]!.set(b, (links[a]!.get(b) || 0) + score)
    links[b]!.set(a, (links[b]!.get(a) || 0) + score)
  }
  for (const [key, list] of comparePairs(collected, frames, steps)) {
    const ahead = key % 8
    const byFirst = new Map<number, Pair[]>()
    const bySecond = new Map<number, Pair[]>()
    for (const pair of list) {
      listUnder(byFirst, pair[0].id, pair)
      listUnder(bySecond, pair[1].id, pair)
    }
    for (const [v, u, score] of list) {
      let others = Math.exp(NONE_FITS)
      for (const [, u2, s] of byFirst.get(v.id)!) if (u2 !== u && !markedTwice(u2, u)) others += Math.exp(s)
      for (const [v2, , s] of bySecond.get(u.id)!) if (v2 !== v && !markedTwice(v2, v)) others += Math.exp(s)
      add(v.id, u.id, clamp(score - Math.log(others), -6, 6) / (1 + 0.3 * (ahead - 1)))
    }
  }
  return links
}

/** Joins the strongest links first, as long as a group does not get two different hens of one picture. */
function mergeMarks(marks: SeenMark[], links: Links): Cluster[] {
  const clusters: (Cluster | null)[] = marks.map((v) => ({
    marks: [v.id],
    byFrame: new Map([[v.frame, [v.id]]]),
    version: 0,
  }))
  const queue = new LinkQueue()
  links.forEach((m, a) =>
    m.forEach((score, b) => {
      if (a < b && score > 0) queue.push({ score, a, b, versionA: 0, versionB: 0 })
    }),
  )

  const costOfMark = (a: number, b: number): number => {
    const A = marks[a]!
    const B = marks[b]!
    return markedTwice(A, B) ? -COST_SAME_BOX * (1 - iou(A, B)) - 1 : -COST_TWO_HENS * Math.min(A.p, B.p, 0.6)
  }
  const costOf = (a: Cluster, b: Cluster): number => {
    let sum = 0
    const [few, many] = a.byFrame.size < b.byFrame.size ? [a, b] : [b, a]
    for (const [frame, list] of few.byFrame) {
      const same = many.byFrame.get(frame)
      if (same) for (const x of list) for (const y of same) sum += costOfMark(x, y)
    }
    return sum
  }

  for (let link = queue.pop(); link; link = queue.pop()) {
    const { score, a, b } = link
    const A = clusters[a]
    const B = clusters[b]
    if (!A || !B || A.version !== link.versionA || B.version !== link.versionB) continue
    if (score + costOf(A, B) <= 0) continue

    // The one with fewer links goes into the other one: less to move.
    const [keep, gone] = links[a]!.size >= links[b]!.size ? [a, b] : [b, a]
    const [kept, moved] = keep === a ? [A, B] : [B, A]
    kept.marks.push(...moved.marks)
    for (const [frame, list] of moved.byFrame) {
      const own = kept.byFrame.get(frame)
      if (own) own.push(...list)
      else kept.byFrame.set(frame, list)
    }
    clusters[gone] = null
    kept.version++

    links[keep]!.delete(gone)
    for (const [other, s] of links[gone]!) {
      if (other === keep) continue
      links[other]!.delete(gone)
      const sum = (links[keep]!.get(other) || 0) + s
      links[keep]!.set(other, sum)
      links[other]!.set(keep, sum)
    }
    links[gone]!.clear()
    for (const [other, s] of links[keep]!) {
      const o = clusters[other]
      if (s <= 0 || !o) continue
      queue.push(
        keep < other
          ? { score: s, a: keep, b: other, versionA: kept.version, versionB: o.version }
          : { score: s, a: other, b: keep, versionA: o.version, versionB: kept.version },
      )
    }
  }
  return clusters.filter((c) => c !== null)
}

/** Puts the marks of all pictures into groups, one for each hen. */
export function groupMarks(frames: Frame[], steps: Step[]): Clusters {
  const collected = collectMarks(frames)
  return {
    marks: collected.marks,
    clusters: mergeMarks(collected.marks, linkMarks(collected, frames, steps)),
    light: collected.light,
  }
}
