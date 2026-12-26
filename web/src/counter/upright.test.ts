import { describe, expect, it } from 'vitest'
import { bestTurn, chooseSamples, turnCopy, turnPoint } from './upright.ts'

describe('finding out which way is up', () => {
  it('turns only when hens are much clearer that way', () => {
    expect(bestTurn({ 0: 20, 1: 5, 2: 0, 3: 4 })).toBe(0)
    expect(bestTurn({ 0: 2, 1: 20, 2: 0, 3: 4 })).toBe(1)
    expect(bestTurn({ 0: 2, 1: 4, 2: 0, 3: 20 })).toBe(3)
    expect(bestTurn({ 0: 16, 1: 20, 2: 0, 3: 0 })).toBe(0)
    expect(bestTurn({ 0: 0, 1: 0, 2: 0, 3: 0 })).toBe(0)
  })

  it('looks at two sharp pictures from the middle of a recording, or at one of a few', () => {
    const shots = [9, 1, 5, 2, 1, 1, 7, 3, 1, 9].map((sharp, i) => ({ sharp, i }))
    expect(chooseSamples(shots).map((s) => s.i)).toEqual([2, 6])
    expect(chooseSamples(shots.slice(0, 3)).map((s) => s.i)).toEqual([1])
    expect(chooseSamples(shots.slice(0, 1)).map((s) => s.i)).toEqual([0])
  })
})

describe('turning everything that belongs to a picture', () => {
  const copy = { w: 3, h: 2, rgb: Uint8Array.from([1, 2, 3, 4, 5, 6].flatMap((n) => [n, 0, 0])) }
  const reds = ({ rgb }: { rgb: Uint8Array }) => [...rgb].filter((_, i) => i % 3 === 0)

  it('turns the small copy like the big picture', () => {
    // 1 2 3        4 1
    // 4 5 6   ->   5 2     a quarter turn clockwise
    //              6 3
    const right = turnCopy(copy, 1)
    expect(right).toMatchObject({ w: 2, h: 3 })
    expect(reds(right)).toEqual([4, 1, 5, 2, 6, 3])
    expect(reds(turnCopy(copy, 3))).toEqual([3, 6, 2, 5, 1, 4])
    expect(turnCopy(copy, 0)).toBe(copy)
    expect(reds(turnCopy(right, 3))).toEqual(reds(copy))
  })

  it('turns the way of the camera too', () => {
    const point = { x: 0.5, y: 0.1, ok: true }
    expect(turnPoint(point, 1)).toEqual({ x: -0.1, y: 0.5, ok: true })
    expect(turnPoint(turnPoint(point, 1), 3)).toEqual(point)
  })
})
