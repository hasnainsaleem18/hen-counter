import { expect, it } from 'vitest'
import { Pace } from './progress.ts'

it('works out the time left from the pictures that are done', () => {
  let now = 1000
  const pace = new Pace([1, 1, 1, 1], () => now)
  expect([pace.picture, pace.of, pace.part, pace.secondsLeft]).toEqual([1, 4, 0, null])
  now += 3000
  pace.next()
  // The first picture is always slow, so one says too little.
  expect([pace.picture, pace.part, pace.secondsLeft]).toEqual([2, 0.25, null])
  now += 1000
  pace.next()
  expect([pace.picture, pace.part, pace.secondsLeft]).toEqual([3, 0.5, 4])
  now += 2000
  pace.next()
  pace.next()
  expect([pace.picture, pace.part, pace.secondsLeft]).toEqual([4, 1, 0])
})

it('knows that larger pictures take longer', () => {
  let now = 0
  const pace = new Pace([1, 1, 2], () => now)
  now += 2000
  pace.next()
  pace.next()
  expect(pace.part).toBe(0.5)
  expect(pace.secondsLeft).toBe(2)
})
