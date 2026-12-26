import { describe, expect, it } from 'vitest'
import { dropDoubles, readOutput, type Detection } from './decode.ts'

const hen = (x: number, y: number, w: number, h: number, p: number): Detection => ({
  kind: 'hen',
  x,
  y,
  w,
  h,
  p,
  sure: true,
})

describe('two boxes on the same bird', () => {
  it('keeps the clearer one', () => {
    const kept = dropDoubles([hen(0.5, 0.5, 0.2, 0.2, 0.6), hen(0.51, 0.5, 0.2, 0.2, 0.9)])
    expect(kept.map((d) => d.p)).toEqual([0.9])
  })

  it('drops a small box that lies wholly inside a larger one', () => {
    const body = hen(0.5, 0.5, 0.3, 0.3, 0.8)
    const head = hen(0.42, 0.42, 0.08, 0.08, 0.5)
    expect(dropDoubles([head, body])).toEqual([body])
    // An egg in front of a larger one is an egg of its own.
    expect(
      dropDoubles([
        { ...head, kind: 'egg' },
        { ...body, kind: 'egg' },
      ]),
    ).toHaveLength(2)
  })

  it('keeps two hens that stand side by side', () => {
    expect(dropDoubles([hen(0.4, 0.5, 0.2, 0.2, 0.9), hen(0.52, 0.5, 0.2, 0.2, 0.8)])).toHaveLength(2)
  })
})

describe('the answer of the model', () => {
  const HEN = 14
  const EGG = 32
  /** One row a place: class, score, and the box in points of a picture of 200 by 100. */
  const output = (rows: [cls: number, p: number, x: number, y: number, w: number, h: number][]) => {
    const places = rows.length
    const data = new Float32Array((4 + 80) * places)
    rows.forEach(([cls, p, ...box], i) => {
      box.forEach((v, k) => (data[k * places + i] = v))
      data[(4 + cls) * places + i] = p
    })
    return { data, places, width: 200, height: 100 }
  }

  it('gives places and sizes as parts of the picture', () => {
    const [found] = readOutput(output([[HEN, 0.75, 50, 25, 40, 20]]))
    expect(found).toMatchObject({ kind: 'hen', p: 0.75, sure: true, x: 0.25, y: 0.25 })
    expect(found!.w).toBeCloseTo(0.2)
    expect(found!.h).toBeCloseTo(0.2)
  })

  it('is not sure of a faint hen, and leaves out fainter ones unless they are asked for', () => {
    const o = output([
      [HEN, 0.25, 50, 50, 20, 20],
      [HEN, 0.1, 150, 50, 20, 20],
      [HEN, 0.05, 100, 50, 20, 20],
    ])
    expect(readOutput(o).map((d) => d.sure)).toEqual([false])
    expect(readOutput(o, 0.08)).toHaveLength(2)
  })

  it('shows faint eggs as not sure, and none from the top third', () => {
    const o = output([
      [EGG, 0.5, 50, 80, 6, 5],
      [EGG, 0.3, 90, 80, 6, 5],
      [EGG, 0.2, 130, 80, 6, 5],
      [EGG, 0.9, 50, 20, 6, 5],
      [0, 0.9, 150, 80, 60, 50],
    ])
    expect(readOutput(o, 0.08)).toEqual([
      expect.objectContaining({ kind: 'egg', x: 0.25, sure: true }),
      expect.objectContaining({ kind: 'egg', x: 0.45, sure: false }),
    ])
  })
})
