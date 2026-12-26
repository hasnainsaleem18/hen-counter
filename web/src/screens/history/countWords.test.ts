import { expect, it } from 'vitest'
import { countWords } from './countWords'

it('says how many hens were counted, and how many of them were added by hand', () => {
  expect(countWords({ n: 58, byHand: 0 })).toBe('Counted 58 hens')
  expect(countWords({ n: 1, byHand: 0 })).toBe('Counted 1 hen')
  expect(countWords({ n: 58, byHand: 1 })).toBe('Counted 57, and 1 added by hand')
})
