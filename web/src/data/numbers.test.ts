import { describe, expect, it } from 'vitest'
import { checkNumber, dayView, eggsOn, lastCount, monthView, todayView } from './numbers.ts'
import type { HenRecord, RecordKind } from './types.ts'

const DAY = '2026-12-26'
let made = 0

/** Records in the order they are written here, one second apart. */
function record(kind: RecordKind, n: number, more: Partial<HenRecord> = {}): HenRecord {
  made += 1
  return {
    id: `record-${String(made).padStart(4, '0')}`,
    shedId: 'shed',
    kind,
    n,
    byHand: 0,
    day: DAY,
    at: made * 1000,
    deleted: false,
    rev: 0,
    ...more,
  }
}

const shuffled = <T>(list: T[]): T[] => [...list].reverse()

describe('the last count', () => {
  it('goes by the time of the records, then by their id, not by their place in the list', () => {
    expect(lastCount([])).toBeUndefined()
    expect(lastCount(shuffled([record('count', 50), record('count', 57), record('eggs', 3)]))?.n).toBe(57)
    const sameTime = [record('count', 50, { id: 'a', at: 5 }), record('count', 57, { id: 'b', at: 5 })]
    expect(lastCount(shuffled(sameTime))?.id).toBe('b')
  })

  it('leaves out a deleted one', () => {
    expect(lastCount([record('count', 58), record('count', 50, { deleted: true })])?.n).toBe(58)
  })
})

describe('eggs of a day', () => {
  it('adds up that day only and is never less than nothing', () => {
    const list = [record('eggs', 5), record('eggs', 3), record('eggs', -2), record('eggs', 9, { day: '2026-12-25' })]
    expect(eggsOn(list, DAY)).toBe(6)
    expect(eggsOn([record('eggs', 3), record('eggs', -3), record('eggs', -3)], DAY)).toBe(0)
    expect(eggsOn([record('eggs', 3, { deleted: true })], DAY)).toBe(0)
  })
})

describe('today', () => {
  it('shows the last count and the eggs of today and yesterday', () => {
    const count = record('count', 57, { byHand: 3 })
    const list = [count, record('eggs', 7), record('eggs', 4, { day: '2026-12-25' })]
    expect(todayView(list, DAY)).toEqual({
      day: DAY,
      lastCount: { n: 57, at: count.at, byHand: 3 },
      eggs: 7,
      eggsYesterday: 4,
    })
  })

  it('shows the last count also when it was on an earlier day', () => {
    expect(todayView([record('count', 56, { day: '2026-12-01' })], DAY).lastCount).toMatchObject({ n: 56 })
  })

  it('works for an empty shed', () => {
    expect(todayView([], DAY)).toEqual({ day: DAY, lastCount: null, eggs: 0, eggsYesterday: 0 })
  })
})

describe('month', () => {
  it('shows every day, the sum and the average of days with eggs', () => {
    const list = [
      record('count', 58, { day: '2026-12-01' }),
      record('eggs', 10, { day: '2026-12-02' }),
      record('eggs', 5, { day: '2026-12-02' }),
      record('eggs', 20, { day: '2026-12-31' }),
      record('eggs', 99, { day: '2026-11-30' }),
      record('eggs', 99, { day: '2027-01-01' }),
      record('count', 1, { day: '2026-12-04', deleted: true }),
      record('count', 50, { day: '2026-12-05' }),
      record('count', 57, { day: '2026-12-05' }),
      record('eggs', 2, { day: '2026-12-05' }),
      record('eggs', -2, { day: '2026-12-05' }),
    ]
    const month = monthView(list, 2026, 11)
    expect(month.days).toHaveLength(31)
    expect(month).toMatchObject({ eggs: 35, average: 18 })
    expect(month.days.slice(0, 5)).toEqual([
      { day: '2026-12-01', hens: 58, eggs: null },
      { day: '2026-12-02', hens: null, eggs: 15 },
      { day: '2026-12-03', hens: null, eggs: null },
      { day: '2026-12-04', hens: null, eggs: null },
      { day: '2026-12-05', hens: 57, eggs: 0 },
    ])
  })

  it('has no average without eggs', () => {
    expect(monthView([], 2026, 1)).toMatchObject({ eggs: 0, average: 0 })
  })
})

describe('one day', () => {
  it('shows its last count, all its counts in order, and when eggs were saved last', () => {
    const list = [
      record('count', 58),
      record('count', 56),
      record('count', 99, { deleted: true }),
      record('eggs', 3),
      record('eggs', 4),
      record('eggs', 5, { deleted: true }),
    ]
    const day = dayView(shuffled(list), DAY)
    expect(day).toMatchObject({ day: DAY, hens: 56, eggs: 7, eggsAt: list[4]!.at })
    expect(day.counts).toEqual([list[0], list[1]])
  })

  it('tells "not counted" from "no hens"', () => {
    expect(dayView([], DAY)).toEqual({ day: DAY, hens: null, eggs: 0, eggsAt: null, counts: [] })
    expect(dayView([record('count', 0)], DAY).hens).toBe(0)
  })
})

describe('allowed numbers', () => {
  it('follows the limits of each kind', () => {
    expect(checkNumber('count', 0)).toBeNull()
    expect(checkNumber('count', -1)).toBe('Enter 0 or more.')
    expect(checkNumber('eggs', -100_000)).toBeNull()
    expect(checkNumber('eggs', -100_001)).toBe('That number is too big.')
    expect(checkNumber('count', 100_000)).toBeNull()
    expect(checkNumber('count', 100_001)).toBe('That number is too big.')
    for (const wrong of [1.5, NaN, Infinity]) expect(checkNumber('count', wrong)).toBe('Enter a whole number.')
  })
})
