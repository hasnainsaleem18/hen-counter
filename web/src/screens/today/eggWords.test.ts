import { expect, it } from 'vitest'
import { eggWords } from './eggWords'

it('puts today next to yesterday', () => {
  expect(eggWords(41, 38)).toBe('3 more than yesterday')
  expect(eggWords(36, 38)).toBe('2 fewer than yesterday')
  expect(eggWords(38, 38)).toBe('Same as yesterday')
})

it('does not call the first eggs of the morning "fewer"', () => {
  expect(eggWords(0, 38)).toBe('38 yesterday')
  expect(eggWords(0, 0)).toBe('None saved yet')
})
