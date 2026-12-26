import { describe, expect, it } from 'vitest'
import { layOut } from './wide.ts'

/** Three views, each half a picture further, the last one a little lower. The recording began somewhere else. */
const places = [
  { x: 1, y: 0.1 },
  { x: 1.5, y: 0.1 },
  { x: 2, y: 0.2 },
]
const cuts = [-Infinity, 1.75, 2.25, Infinity]

describe('the wide picture', () => {
  it('shows every view in its own strip, without a gap', () => {
    const { width, height, strips } = layOut({ places, cuts }, 1200, 900, false)
    expect([width, height]).toEqual([2400, 990])
    expect(strips.map((s) => [s!.from.x, s!.from.w])).toEqual([
      [0, 900],
      [300, 600],
      [300, 900],
    ])
    expect(strips.map((s) => s!.to.x)).toEqual([0, 900, 1500])
    expect(strips[2]!.to.y).toBeCloseTo(90)
    strips.slice(1).forEach((s, i) => expect(strips[i]!.to.x + strips[i]!.to.w).toBeGreaterThanOrEqual(s!.to.x))
  })

  it('puts a hen where its view shows it', () => {
    const layout = layOut({ places, cuts }, 1200, 900, false)
    // In the middle of the second view.
    const hen = { x: 2, y: 0.6, w: 0.1, h: 0.2 }
    expect(layout.place(hen)).toEqual({ x: 1200, y: 450, w: 120, h: 180 })
    const { x, y, w, h } = layout.parts(hen)
    expect([x, y, w, h].map((v) => +v.toFixed(4))).toEqual([0.5, 0.4545, 0.05, 0.1818])
  })

  it('is made smaller when the views are large', () => {
    expect(layOut({ places, cuts }, 2400, 1800, false).height).toBe(990)
  })

  it('leaves out a view that owns nothing', () => {
    const hidden = layOut({ places, cuts: [-Infinity, 2, 2, Infinity] }, 1200, 900, false)
    expect(hidden.strips[1]).toBeNull()
  })

  it('runs down when the phone moved up or down', () => {
    // The way of the sweep is x, also here. Views are 600 wide and 800 high.
    const layout = layOut({ places, cuts }, 600, 800, true)
    expect([layout.width, layout.height]).toEqual([660, 1600])
    expect(layout.strips.map((s) => [s!.from.y, s!.from.h])).toEqual([
      [0, 600],
      [200, 400],
      [200, 600],
    ])
    expect(layout.strips.map((s) => s!.to.y)).toEqual([0, 600, 1000])
    expect(layout.place({ x: 2, y: 0.6, w: 0.1, h: 0.2 })).toEqual({ x: 300, y: 800, w: 120, h: 80 })
  })
})
