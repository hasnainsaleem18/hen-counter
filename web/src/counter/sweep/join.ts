import { inside } from '../geometry.ts'
import type { Kind } from '../types.ts'
import type { Detection } from '../decode.ts'

/** Where a view lies in the whole sweep, in picture widths (x) and heights (y). */
export interface ViewPlace {
  x: number
  y: number
}

export interface Aligned {
  places: ViewPlace[]
  /** View i shows the strip from cuts[i] to cuts[i + 1]. */
  cuts: number[]
}

/** Moves every view a little, so that the hens that two neighbours both show lie on top of each other. */
export function alignViews(views: ViewPlace[], found: { kind: Kind; x: number; y: number }[][]): Aligned {
  const places = views.map(({ x, y }) => ({ x, y }))
  const n = places.length
  for (let i = 1; i < n; i++) {
    const before = found[i - 1]!.filter((d) => d.kind === 'hen')
    const here = found[i]!.filter((d) => d.kind === 'hen')
    if (before.length < 3 || here.length < 3) continue
    const ox = places[i]!.x - places[i - 1]!.x
    const oy = places[i]!.y - places[i - 1]!.y
    let best = { matches: 0, ex: 0, ey: 0, rest: 0 }
    // Try to lay each hen of one view on each hen of the other, and see how many others then match too.
    for (const u of before) {
      for (const w of here) {
        const ex = u.x - w.x - ox
        const ey = u.y - w.y - oy
        if (Math.abs(ex) > 0.12 || Math.abs(ey) > 0.08) continue
        let matches = 0
        let rest = 0
        for (const q of here) {
          let nearest = 1
          for (const p of before) {
            nearest = Math.min(nearest, Math.max(Math.abs(p.x - q.x - ox - ex), Math.abs(p.y - q.y - oy - ey)))
          }
          if (nearest < 0.02) {
            matches++
            rest += nearest
          }
        }
        if (matches > best.matches || (matches === best.matches && rest < best.rest)) best = { matches, ex, ey, rest }
      }
    }
    if (best.matches < 3) continue
    for (const p of places.slice(i)) {
      p.x += best.ex
      p.y += best.ey
    }
  }
  const cuts = [-Infinity]
  for (let i = 1; i < n; i++) cuts.push((places[i - 1]!.x + places[i]!.x) / 2 + 0.5)
  cuts.push(Infinity)
  return { places, cuts }
}

/** How far a place lies outside the strip of a view, 0 when it is inside. */
export function outsideStrip(cuts: number[], view: number, x: number): number {
  return Math.max(cuts[view]! - x, x - cuts[view + 1]!, 0)
}

/** Why a hen counts: its own strip shows it, it stands near a seam, or it is clear although it is outside the strip. */
const IN_STRIP = 0
const NEAR_SEAM = 1
const CLEAR = 2

const SEAM = 0.07
const CLEAR_ENOUGH = 0.35

export interface JoinedDot extends Detection {
  /** The view that showed it. x and y are places in the whole sweep. */
  view: number
  outside: boolean
}

/**
 * Counts the hens of a few pictures that lie next to each other. Each view counts the hens in its own strip.
 * A hen that no strip owns walked over a seam, or was hidden when its strip was looked at: near a seam, or clearly seen, it still counts.
 */
export function joinViews({ places, cuts }: Aligned, found: Detection[][]): JoinedDot[] {
  const candidates = found.flatMap((list, view) =>
    list.flatMap((d) => {
      const x = places[view]!.x + d.x
      const y = places[view]!.y + d.y
      const outside = outsideStrip(cuts, view, x)
      if (outside <= 0) return { ...d, x, y, view, why: IN_STRIP }
      if (outside < SEAM) return { ...d, x, y, view, why: NEAR_SEAM }
      return d.p >= CLEAR_ENOUGH ? { ...d, x, y, view, why: CLEAR } : []
    }),
  )
  candidates.sort((a, b) => a.why - b.why || b.p - a.p)

  const kept: typeof candidates = []
  for (const a of candidates) {
    const known = kept.some((b) => {
      if (a.view === b.view || a.kind !== b.kind) return false
      return inside(a, b) > (a.why || b.why ? 0.35 : 0.5)
    })
    if (!known) kept.push(a)
  }
  return kept.map(({ why, ...d }) => ({ ...d, outside: why !== IN_STRIP }))
}
