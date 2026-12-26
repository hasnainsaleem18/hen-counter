import { expect, it } from 'vitest'
import { cutPhoto } from './photo.ts'

it('leaves a usual photo whole', () => {
  expect(cutPhoto(4032, 3024)).toEqual([{ part: { x: 0, y: 0, w: 4032, h: 3024 }, x: 0, y: 0 }])
  expect(cutPhoto(1080, 2220)).toHaveLength(1)
})

it.each([
  ['wide', 8000, 2000],
  ['tall', 2000, 8000],
])('cuts a %s panorama into pieces that cover all of it and share a part', (_, w, h) => {
  const wide = w > h
  const pieces = cutPhoto(w, h)
  const starts = pieces.map(({ part }) => (wide ? part.x : part.y))
  expect(pieces.every(({ part }) => (wide ? part.w === 3000 && part.h === h : part.h === 3000 && part.w === w))).toBe(
    true,
  )
  expect(starts[0]).toBe(0)
  expect(starts.at(-1)).toBe(5000)
  starts.slice(1).forEach((s, i) => {
    expect(s - starts[i]!).toBeGreaterThan(0)
    expect(s - starts[i]!).toBeLessThanOrEqual(3000 * 0.55)
  })
  expect(pieces.map(({ x, y }) => (wide ? x : y))).toEqual(starts.map((s) => s / 3000))
})
