import { expect, it } from 'vitest'
import type { Mark } from './machine'
import { doubtWords, unsureWords } from './resultWords'

const mark = (kind: 'hen' | 'egg'): Mark => ({ id: 1, kind, x: 0, y: 0, w: 0, h: 0, sure: false, added: false })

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
