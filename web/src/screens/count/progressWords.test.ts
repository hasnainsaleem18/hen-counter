import { expect, it } from 'vitest'
import { progressWords } from './progressWords'

it('says how far the first loading is', () => {
  expect(progressWords({ step: 'loading', done: 12_100_000, total: 38_000_000 })).toMatchObject({
    now: 'Getting the counter ready, first time only',
    far: '12 of 38 MB',
  })
  expect(progressWords({ step: 'loading', done: 0, total: 0 }).part).toBe(0)
})

it('says how long the count still takes', () => {
  const counting = { step: 'counting', picture: 24, of: 38, part: 0.63, preview: null } as const
  expect(progressWords({ ...counting, secondsLeft: 17.2 })).toEqual({
    now: 'About 20 seconds left',
    far: 'Picture 24 of 38',
    part: 0.63,
  })
  expect(progressWords({ ...counting, secondsLeft: 3 }).now).toBe('A few seconds left')
  expect(progressWords({ ...counting, secondsLeft: null }).now).toBe('Looking for hens')
  expect(progressWords({ ...counting, secondsLeft: null, of: 1 }).far).toBe('')
})

it('has words before anything is known', () => {
  expect(progressWords(null)).toEqual({ now: 'Getting the pictures ready', far: '', part: 0 })
})
