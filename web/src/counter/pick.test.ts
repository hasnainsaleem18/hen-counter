import { expect, it } from 'vitest'
import { Pick } from './pick.ts'

const at = (x: number, t: number, sharp: number) => ({ x, y: 0, t, sharp })

it('keeps the sharpest picture of every small piece of the way', () => {
  const pick = new Pick()
  const blurry = at(0, 0, 1)
  const sharp = at(0.02, 0.1, 5)
  const worse = at(0.04, 0.2, 3)
  expect(pick.add(blurry)).toBeNull()
  // It gives back what is not needed any more, so that its memory can be freed.
  expect(pick.add(sharp)).toBe(blurry)
  expect(pick.add(worse)).toBe(worse)
  const next = at(0.08, 0.3, 1)
  expect(pick.add(next)).toBeNull()
  expect(pick.kept).toEqual([sharp])
  expect(pick.end()).toEqual([sharp, next])
})

it('also starts a new piece after a while, because hens move when the phone does not', () => {
  const pick = new Pick()
  for (let i = 0; i <= 20; i++) pick.add(at(0, i / 10, 1))
  expect(pick.end().map((p) => p.t)).toEqual([0, 0.4, 0.8, 1.2, 1.6, 2])
})

it('counts the way back as way too', () => {
  const pick = new Pick()
  for (const x of [0, 0.05, 0, 0.05]) pick.add(at(x, 0, 1))
  expect(pick.end()).toHaveLength(2)
})

it('keeps the sharper one of two neighbours when there are too many', () => {
  const pick = new Pick()
  const sharps = [1, 2, 4, 3, 5]
  sharps.forEach((sharp, i) => pick.add(at(i, i, sharp)))
  expect(pick.end(3).map((p) => p.sharp)).toEqual([2, 4, 5])
})
