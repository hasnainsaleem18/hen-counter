import type { PathPoint } from './path.ts'

interface Placed {
  x: number
  sharp: number
}

/**
 * The part of the recording that goes from one end to the other, once. Small swings back are fine.
 * Going all the way back over the same hens is left out: the wide picture shows each place once.
 */
export function oneWay<T extends PathPoint>(points: T[]): T[] {
  let first = 0
  let last = 0
  let longest = -1
  for (const direction of [1, -1]) {
    let start = 0
    points.forEach((p, i) => {
      if (!p.ok || direction * p.x <= direction * points[start]!.x) start = i
      const length = direction * (p.x - points[start]!.x)
      if (length > longest + 0.02) {
        first = start
        last = i
        longest = length
      }
    })
  }
  return points.slice(first, last + 1)
}

/** The first and last view may be this far from the ends of the sweep. */
const END = 0.12
/** Views further apart than this leave something out between them. */
const WIDEST_GAP = 0.5

/** Chooses few, sharp pictures that cover the whole sweep together: the cheapest way from one end to the other. */
export function chooseViews<T extends Placed>(points: T[]): T[] {
  const sorted = [...points].sort((a, b) => a.x - b.x)
  const n = sorted.length
  if (!n) return []
  const usual = sorted.map((p) => p.sharp).sort((a, b) => a - b)[n >> 1]! || 1
  const low = sorted[0]!.x
  const high = sorted[n - 1]!.x
  const costOf = (p: T) => 0.12 + 0.3 * Math.min(6, usual / Math.max(p.sharp, 1e-6))

  const cost: number[] = []
  const before: number[] = []
  sorted.forEach((p, i) => {
    let best = p.x - low <= END ? 0 : Infinity
    let from = -1
    for (let j = 0; j < i; j++) {
      const gap = p.x - sorted[j]!.x
      const c = cost[j]! + (gap > WIDEST_GAP ? 40 * (gap - WIDEST_GAP) : 0)
      if (c < best) {
        best = c
        from = j
      }
    }
    cost[i] = best + costOf(p)
    before[i] = from
  })
  let end = -1
  for (let i = 0; i < n; i++) if (high - sorted[i]!.x <= END && (end < 0 || cost[i]! < cost[end]!)) end = i
  const chosen: T[] = []
  for (; end >= 0; end = before[end]!) chosen.unshift(sorted[end]!)
  return chosen
}
