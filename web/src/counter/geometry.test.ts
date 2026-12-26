import { expect, it } from 'vitest'
import { inside, iou, swapAxes } from './geometry.ts'

const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h })

it('says how well two boxes cover each other', () => {
  expect(iou(box(0.5, 0.5, 0.2, 0.2), box(0.5, 0.5, 0.2, 0.2))).toBeCloseTo(1)
  expect(iou(box(0.5, 0.5, 0.2, 0.2), box(0.6, 0.5, 0.2, 0.2))).toBeCloseTo(1 / 3)
  expect(iou(box(0.2, 0.2, 0.2, 0.2), box(0.8, 0.8, 0.2, 0.2))).toBe(0)
  // Only touching is not covering.
  expect(iou(box(0.25, 0.5, 0.5, 0.5), box(0.75, 0.5, 0.5, 0.5))).toBe(0)
})

it('says how much of the smaller box lies inside the other', () => {
  expect(inside(box(0.5, 0.5, 0.4, 0.4), box(0.5, 0.5, 0.1, 0.1))).toBeCloseTo(1)
  expect(inside(box(0.5, 0.5, 0.4, 0.4), box(0.7, 0.5, 0.1, 0.1))).toBeCloseTo(0.5)
})

it('turns up and down into sideways and back', () => {
  const b = { ...box(0.1, 0.2, 0.3, 0.4), p: 1 }
  expect(swapAxes(b)).toEqual({ x: 0.2, y: 0.1, w: 0.4, h: 0.3, p: 1 })
  expect(swapAxes(swapAxes(b))).toEqual(b)
})
