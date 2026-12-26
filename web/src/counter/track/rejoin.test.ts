import { describe as group, expect, it } from 'vitest'
import type { Frame } from './motion.ts'
import { cameBack, type Hen } from './rejoin.ts'

/** Pictures of a phone that looks at these places one after the other. */
const lookingAt = (places: number[]) => places.map((x) => ({ x, y: 0 }) as Frame)

/** A hen in the middle of the picture, first seen in that picture. */
const firstSeenIn = (frame: number) => ({ best: new Map([[frame, { x: 0.5, y: 0.5 }]]) }) as unknown as Hen

const there = (n: number) => Array.from({ length: n }, () => 0)
const elsewhere = (n: number) => Array.from({ length: n }, () => 1.5)

group('a hen that is first seen when the phone is back', () => {
  it('was counted before, if its place was in view and then away for a while', () => {
    expect(cameBack(firstSeenIn(11), lookingAt([...there(4), ...elsewhere(7), 0]))).toBe(true)
  })

  it('is new, if its place was away for a moment only', () => {
    expect(cameBack(firstSeenIn(9), lookingAt([...there(4), ...elsewhere(5), 0]))).toBe(false)
  })

  it('is new, if its place was hardly in view before', () => {
    expect(cameBack(firstSeenIn(10), lookingAt([...there(3), ...elsewhere(7), 0]))).toBe(false)
  })

  it('is new, if its place was in view all the time or never before', () => {
    expect(cameBack(firstSeenIn(11), lookingAt(there(12)))).toBe(false)
    expect(cameBack(firstSeenIn(11), lookingAt([...elsewhere(11), 0]))).toBe(false)
  })
})
