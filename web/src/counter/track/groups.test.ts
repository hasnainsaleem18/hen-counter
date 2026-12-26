import { expect, it } from 'vitest'
import { groupMarks } from './groups.ts'
import type { Frame, Mark, Step } from './motion.ts'

const copy = { w: 64, h: 48, rgb: new Uint8Array(64 * 48 * 3).fill(120) }
const hen = (x: number): Mark => ({ x, y: 0.5, w: 0.12, h: 0.12, p: 0.8 })
const picture = (...places: number[]): Frame => ({ ...copy, x: 0, y: 0, hens: places.map(hen) })
/** Nothing moves between the pictures. */
const still: Step = { follow: (x, y) => [x, y], found: [] }

it('keeps two hens of one picture apart, although marks between them lead from one to the other', () => {
  const [a, b] = [0.4, 0.54]
  const frames = [picture(a, b), picture(0.42), picture(0.48), picture(0.46), picture(0.4), picture(a, b)]
  const { marks, clusters } = groupMarks(
    frames,
    frames.slice(1).map(() => still),
  )
  const places = clusters.map((c) => c.marks.map((id) => marks[id]!.x))
  expect(places.filter((list) => list.includes(a) && list.includes(b))).toEqual([])
  expect(places.some((list) => list.includes(0.46))).toBe(true)
})
