import { describe, expect, it } from 'vitest'
import {
  ago,
  clock,
  countOf,
  dayAndDate,
  isDay,
  longDate,
  monthAfter,
  monthKey,
  monthName,
  shortDay,
  whenSeen,
} from './words'

const at = (day: string, time: string) => new Date(`${day}T${time}`).getTime()

describe('numbers with their word', () => {
  it('uses one word for one and another for more', () => {
    expect(countOf(1, 'hen')).toBe('1 hen')
    expect(countOf(0, 'hen')).toBe('0 hens')
    expect(countOf(1037, 'egg')).toBe('1,037 eggs')
    expect(countOf(1, 'person', 'people')).toBe('1 person')
    expect(countOf(3, 'person', 'people')).toBe('3 people')
  })
})

describe('dates', () => {
  it('writes a day in full', () => {
    expect(dayAndDate('2026-12-25')).toBe('Friday 25 December')
    expect(longDate('2026-12-01')).toBe('1 December')
    expect(shortDay('2026-12-26')).toBe('Sat')
  })
  it('knows a real day from a wrong one', () => {
    expect(isDay('2026-12-25')).toBe(true)
    expect(isDay('2026-02-30')).toBe(false)
    expect(isDay('yesterday')).toBe(false)
  })
  it('walks from month to month across a year', () => {
    expect(monthAfter({ year: 2026, month: 11 }, 1)).toEqual({ year: 2027, month: 0 })
    expect(monthAfter({ year: 2026, month: 0 }, -1)).toEqual({ year: 2025, month: 11 })
    expect(monthKey({ year: 2026, month: 0 })).toBe('2026-01')
  })
  it('names the year only when it is another year', () => {
    expect(monthName({ year: 2026, month: 11 }, '2026-12-26')).toBe('December')
    expect(monthName({ year: 2025, month: 11 }, '2026-12-26')).toBe('December 2025')
  })
})

describe('times', () => {
  it('writes the clock as people say it', () => {
    expect(clock(at('2026-12-26', '07:10'))).toBe('7:10 am')
    expect(clock(at('2026-12-26', '00:05'))).toBe('12:05 am')
    expect(clock(at('2026-12-26', '12:00'))).toBe('12:00 pm')
    expect(clock(at('2026-12-26', '19:30'))).toBe('7:30 pm')
  })
  it('says when the hens were seen, seen from today', () => {
    expect(whenSeen(at('2026-12-26', '07:10'), '2026-12-26')).toBe('at 7:10 am')
    expect(whenSeen(at('2026-12-25', '07:10'), '2026-12-26')).toBe('yesterday at 7:10 am')
    expect(whenSeen(at('2026-12-12', '07:10'), '2026-12-26')).toBe('on 12 December')
  })
  it('says how long ago something was saved', () => {
    const now = at('2026-12-26', '12:00')
    expect(ago(now - 20_000, now)).toBe('just now')
    expect(ago(now - 60_000, now)).toBe('1 minute ago')
    expect(ago(now - 120_000, now)).toBe('2 minutes ago')
    expect(ago(now - 3 * 3_600_000, now)).toBe('3 hours ago')
    expect(ago(at('2026-12-20', '12:00'), now)).toBe('on 20 December')
  })
})
