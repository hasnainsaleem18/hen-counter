import { beforeEach, describe, expect, it, vi } from 'vitest'
import { likesWide, rememberLength, rememberWide, usualLength } from './habits.ts'

beforeEach(() => localStorage.clear())

describe('what the phone remembers', () => {
  it('starts with the wide lens until the person changes it', () => {
    expect(likesWide()).toBe(true)
    rememberWide(false)
    expect(likesWide()).toBe(false)
    rememberWide(true)
    expect(likesWide()).toBe(true)
  })

  it('knows the usual length of a sweep, for each lens, and one odd sweep changes nothing', () => {
    const first = usualLength(false)
    for (const length of [2, 2.2, 0.3, 2.1]) rememberLength(false, length)
    expect(usualLength(false)).toBeCloseTo(2.1)
    expect(usualLength(true)).toBe(first)
  })

  it('forgets old sweeps', () => {
    for (let i = 0; i < 5; i++) rememberLength(true, 1)
    for (let i = 0; i < 3; i++) rememberLength(true, 3)
    expect(usualLength(true)).toBe(3)
  })

  it('works when the phone refuses to remember, or remembers nonsense', () => {
    localStorage.setItem('counter.sweep-lengths.wide', '{"not":"a list"}')
    expect(usualLength(true)).toBeGreaterThan(0)
    localStorage.setItem('counter.sweep-lengths.wide', 'not even json')
    expect(usualLength(true)).toBeGreaterThan(0)
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new DOMException('No', 'SecurityError')
      },
      setItem: () => {
        throw new DOMException('Full', 'QuotaExceededError')
      },
    })
    expect(likesWide()).toBe(true)
    expect(usualLength(true)).toBeGreaterThan(0)
    expect(() => rememberLength(true, 2)).not.toThrow()
    vi.unstubAllGlobals()
  })
})
