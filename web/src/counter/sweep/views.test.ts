import { describe, expect, it } from 'vitest'
import { chooseViews, oneWay } from './views.ts'

const path = (xs: number[]) => xs.map((x) => ({ x, y: 0, ok: true, sharp: 1 }))
const xs = (points: { x: number }[]) => points.map((p) => p.x)

describe('the way from one end to the other', () => {
  it('leaves out the swing back', () => {
    expect(xs(oneWay(path([0, 0.3, 0.6, 1, 1.4, 1.1, 0.8])))).toEqual([0, 0.3, 0.6, 1, 1.4])
  })

  it('works to the left too, and keeps small swings', () => {
    expect(xs(oneWay(path([0, 0.1, -0.4, -0.3, -0.9])))).toEqual([0.1, -0.4, -0.3, -0.9])
  })

  it('starts after a jump that could not be followed', () => {
    const points = path([0, 0.2, 0.2, 0.5, 0.9])
    points[2]!.ok = false
    expect(xs(oneWay(points))).toEqual([0.2, 0.5, 0.9])
  })

  it('keeps the only picture', () => {
    expect(xs(oneWay(path([0])))).toEqual([0])
    expect(oneWay([])).toEqual([])
  })
})

describe('the pictures that are shown', () => {
  it('are few, cover everything, and are the sharp ones', () => {
    const points = Array.from({ length: 31 }, (_, i) => ({ x: i * 0.05, sharp: i % 7 === 3 ? 10 : 1 }))
    const views = chooseViews(points)
    expect(views.length).toBeLessThanOrEqual(5)
    expect(views[0]!.x).toBeLessThanOrEqual(0.12)
    expect(views.at(-1)!.x).toBeGreaterThanOrEqual(1.38)
    views.slice(1).forEach((v, i) => expect(v.x - views[i]!.x).toBeLessThanOrEqual(0.51))
    // The first and the last one have to be near the ends, where no sharp one is.
    expect(views.slice(1, -1).map((v) => v.sharp)).toEqual(views.slice(1, -1).map(() => 10))
  })

  it('leave no place out when the recording has a gap', () => {
    expect(xs(chooseViews(path([0, 0.1, 1.2, 1.3])))).toEqual(expect.arrayContaining([0.1, 1.2]))
  })
})
