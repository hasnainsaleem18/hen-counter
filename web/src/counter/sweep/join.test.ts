import { describe, expect, it } from 'vitest'
import type { Detection } from '../decode.ts'
import { alignViews, joinViews } from './join.ts'

/** Hens in places of the whole panorama, in widths of one piece. */
const HENS = [0.1, 0.25, 0.42, 0.55, 0.68, 0.79, 0.93, 1.08, 1.21, 1.36, 1.49, 1.62].map((x, i) => ({
  x,
  y: 0.3 + 0.12 * (i % 4),
}))

const see = (view: { x: number; y: number }, off = 0): Detection[] =>
  HENS.filter((h) => h.x - view.x > 0.02 && h.x - view.x < 0.98).map((h) => ({
    kind: 'hen',
    x: h.x - view.x + off,
    y: h.y - view.y,
    w: 0.09,
    h: 0.1,
    p: 0.8,
    sure: true,
  }))

describe('pieces of a panorama', () => {
  const views = [
    { x: 0, y: 0 },
    { x: 0.4, y: 0 },
    { x: 0.75, y: 0 },
  ]

  it('counts a hen that several pieces show once', () => {
    const found = views.map((v) => see(v))
    expect(found.flat().length).toBeGreaterThan(HENS.length)
    const dots = joinViews(alignViews(views, found), found)
    expect(dots.map((d) => +d.x.toFixed(2)).sort((a, b) => a - b)).toEqual(HENS.map((h) => h.x))
  })

  it('moves a piece that does not lie quite right', () => {
    const found = [see(views[0]!), see(views[1]!, 0.05), see(views[2]!, 0.05)]
    const { places } = alignViews(views, found)
    expect(places[1]!.x).toBeCloseTo(0.35)
    expect(places[2]!.x).toBeCloseTo(0.7)
    expect(joinViews(alignViews(views, found), found)).toHaveLength(HENS.length)
  })

  it('keeps a clear hen that walked over the seam, and marks it as outside its strip', () => {
    const found = views.map((v) => see(v))
    const aligned = alignViews(views, found)
    const walker: Detection = { kind: 'hen', x: 0.95, y: 0.9, w: 0.09, h: 0.1, p: 0.8, sure: true }
    const count = (extra: Detection) => joinViews(aligned, [[...found[0]!, extra], found[1]!, found[2]!])
    const dots = count(walker)
    expect(dots).toHaveLength(HENS.length + 1)
    expect(dots.filter((d) => d.outside)).toEqual([expect.objectContaining({ view: 0, y: 0.9 })])
    expect(count({ ...walker, p: 0.2 })).toHaveLength(HENS.length)
  })
})
