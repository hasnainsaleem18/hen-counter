import { expect, it } from 'vitest'
import type { Mark } from './machine'
import { doubtWords, seenWords, unsureWords } from './resultWords'

const mark = (kind: 'hen' | 'egg'): Mark => ({ id: 1, kind, x: 0, y: 0, w: 0, h: 0, sure: false, added: false })

it('says how many are not seen, that all are here, or that there are more', () => {
  expect(seenWords(56, 58)).toEqual({
    head: 'of 58 hens seen',
    note: '2 not seen. Look in the baskets and behind the drinker.',
  })
  expect(seenWords(58, 58).note).toBe('All your hens are here.')
  expect(seenWords(61, 58).note).toBe('3 more than your total.')
})

it('names what it was not sure about', () => {
  expect(unsureWords([mark('hen')])).toBe('1 hen it was not sure about')
  expect(unsureWords([mark('hen'), mark('hen'), mark('egg')])).toBe('2 hens and 1 egg it was not sure about')
  expect(unsureWords([mark('egg')])).toBe('1 egg it was not sure about')
})

it('says one reason to count again, the most important first', () => {
  expect(doubtWords({ tooFast: false, quality: 'good' })).toBeNull()
  expect(doubtWords({ tooFast: true, quality: 'dark' })).toMatch(/dark/)
  expect(doubtWords({ tooFast: true, quality: 'good' })).toMatch(/too fast/)
})
