import { describe, expect, it } from 'vitest'
import {
  checkNumber,
  dayView,
  eggsOn,
  lastCount,
  missing,
  missingAtEndOf,
  monthView,
  todayView,
  total,
} from './numbers.ts'
import type { HenRecord, LogLine, RecordKind } from './types.ts'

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
    by: null,
    byName: null,
    deleted: false,
    rev: 0,
    ...more,
  }
}

const shuffled = <T>(list: T[]): T[] => [...list].reverse()

describe('total', () => {
  it('is start plus new minus died', () => {
    expect(total([])).toBe(0)
    expect(total([record('start', 58), record('new', 5), record('died', 3), record('start', 2)])).toBe(62)
  })

  it('does not change with a count, found hens or eggs', () => {
    expect(total([record('start', 58), record('count', 50), record('found', 8), record('eggs', 12)])).toBe(58)
  })

  it('leaves out deleted records', () => {
    expect(total([record('start', 58), record('died', 3, { deleted: true })])).toBe(58)
  })
})

describe('missing', () => {
  it('is nothing without a count', () => {
    expect(missing([record('start', 58), record('found', 2)])).toBe(0)
  })

  it('is what the last count did not see', () => {
    expect(missing([record('start', 58), record('count', 50), record('count', 56)])).toBe(2)
  })

  it('is never less than nothing', () => {
    expect(missing([record('start', 58), record('count', 60)])).toBe(0)
    expect(missing([record('start', 58), record('count', 56), record('found', 5)])).toBe(0)
  })

  it('does not change when hens come or die after the count', () => {
    const counted = [record('start', 58), record('count', 56)]
    expect(missing([...counted, record('new', 5)])).toBe(2)
    expect(missing([...counted, record('died', 1)])).toBe(2)
  })

  it('takes off the hens that were found after the count, not those from before', () => {
    const before = [record('start', 58), record('found', 3), record('count', 54)]
    expect(missing(before)).toBe(4)
    expect(missing([...before, record('found', 1)])).toBe(3)
    expect(missing([...before, record('found', 1), record('found', 3)])).toBe(0)
  })

  it('covers missing hens that turned out to be dead', () => {
    expect(missing([record('start', 58), record('count', 56), record('died', 2), record('found', 2)])).toBe(0)
  })

  it('goes by the time of the records, then by their id, not by their place in the list', () => {
    const list = [record('start', 58), record('count', 50), record('count', 57), record('found', 1)]
    expect(missing(shuffled(list))).toBe(0)
    const sameTime = [
      record('start', 58, { at: 1 }),
      record('count', 50, { id: 'a', at: 5 }),
      record('count', 57, { id: 'b', at: 5 }),
    ]
    expect(missing(shuffled(sameTime))).toBe(1)
    expect(lastCount(sameTime)?.id).toBe('b')
  })

  it('leaves out a deleted count', () => {
    expect(missing([record('start', 58), record('count', 58), record('count', 50, { deleted: true })])).toBe(0)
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

describe('a day with missing hens', () => {
  const start = record('start', 58, { day: '2026-12-20' })

  it('looks at the last count of that day and at what happened until its end', () => {
    const count = record('count', 56, { day: '2026-12-21' })
    expect(missingAtEndOf([start, count], '2026-12-21')).toBe(2)
    expect(missingAtEndOf([start, count, record('found', 2, { day: '2026-12-21' })], '2026-12-21')).toBe(0)
    expect(missingAtEndOf([start, count, record('found', 2, { day: '2026-12-22' })], '2026-12-21')).toBe(2)
  })

  it('is not one without a count, even when hens are still missing from before', () => {
    expect(missingAtEndOf([start, record('count', 56, { day: '2026-12-21' })], '2026-12-22')).toBe(0)
  })

  it('does not change because of later days', () => {
    const count = record('count', 58, { day: '2026-12-21' })
    expect(missingAtEndOf([start, count, record('new', 5, { day: '2026-12-23' })], '2026-12-21')).toBe(0)
  })
})

describe('today', () => {
  it('shows the numbers of the shed and the last seven days', () => {
    const count = record('count', 57, { byHand: 3 })
    const list = [
      record('start', 58),
      count,
      record('eggs', 7),
      record('eggs', 4, { day: '2026-12-25' }),
      record('eggs', 2, { day: '2026-12-20' }),
    ]
    const today = todayView(list, DAY)
    expect(today).toMatchObject({ day: DAY, total: 58, missing: 1, eggs: 7, eggsYesterday: 4 })
    expect(today.lastCount).toEqual({ n: 57, at: count.at, byHand: 3 })
    expect(today.week.map((d) => d.day)).toEqual([
      '2026-12-20',
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
      '2026-12-24',
      '2026-12-25',
      DAY,
    ])
    expect(today.week.map((d) => d.eggs)).toEqual([2, 0, 0, 0, 0, 4, 7])
  })

  it('works for an empty shed', () => {
    expect(todayView([], DAY)).toMatchObject({ total: 0, missing: 0, lastCount: null, eggs: 0, eggsYesterday: 0 })
  })

  it('never shows less than no hens, even if two phones both saved the last death', () => {
    expect(todayView([record('start', 1), record('died', 1), record('died', 1)], DAY).total).toBe(0)
  })
})

describe('month', () => {
  it('shows every day, the sum, the average of days with eggs and the best day', () => {
    const list = [
      record('start', 58, { day: '2026-12-01' }),
      record('eggs', 10, { day: '2026-12-02' }),
      record('eggs', 5, { day: '2026-12-02' }),
      record('eggs', 20, { day: '2026-12-31' }),
      record('eggs', 99, { day: '2026-11-30' }),
      record('eggs', 99, { day: '2027-01-01' }),
      record('count', 57, { day: '2026-12-03' }),
      record('new', 1, { day: '2026-12-04', deleted: true }),
    ]
    const month = monthView(list, 2026, 11)
    expect(month.days).toHaveLength(31)
    expect(month.eggs).toBe(35)
    expect(month.average).toBe(18)
    expect(month.most).toEqual({ day: '2026-12-31', eggs: 20 })
    expect(month.days[0]).toEqual({ day: '2026-12-01', eggs: 0, any: true, missing: false })
    expect(month.days[1]).toEqual({ day: '2026-12-02', eggs: 15, any: true, missing: false })
    expect(month.days[2]).toEqual({ day: '2026-12-03', eggs: 0, any: true, missing: true })
    expect(month.days[3]).toEqual({ day: '2026-12-04', eggs: 0, any: false, missing: false })
  })

  it('has no average and no best day without eggs', () => {
    expect(monthView([], 2026, 1)).toMatchObject({ eggs: 0, average: 0, most: null })
  })
})

describe('one day', () => {
  const line = (more: Partial<LogLine>): LogLine => ({
    id: 'change',
    shedId: 'shed',
    recordId: 'r',
    action: 'edit',
    undoes: null,
    by: null,
    byName: null,
    at: 0,
    rev: 0,
    before: { kind: 'count', n: 50, byHand: 0, day: DAY, at: 0 },
    after: { kind: 'count', n: 56, byHand: 0, day: DAY, at: 0 },
    ...more,
  })

  it('shows the total at its end, its records without eggs and who saved eggs last', () => {
    const list = [
      record('start', 58, { day: '2026-12-20' }),
      record('died', 2, { day: '2026-12-25' }),
      record('count', 56, { day: '2026-12-25' }),
      record('eggs', 3, { day: '2026-12-25', byName: 'Sara' }),
      record('eggs', 4, { day: '2026-12-25', byName: 'Ali' }),
      record('new', 9, { day: DAY }),
    ]
    const day = dayView(shuffled(list), [], '2026-12-25')
    expect(day).toMatchObject({ day: '2026-12-25', total: 56, eggs: 7, eggsBy: { name: 'Ali', at: list[4]!.at } })
    expect(day.records.map((r) => r.kind)).toEqual(['died', 'count'])
    expect(dayView(list, [], '2026-12-19')).toMatchObject({ total: 0, eggs: 0, eggsBy: null, records: [], changes: [] })
  })

  it('shows edits, deletes and undos, newest first, but no plain additions', () => {
    const lines = [
      line({ id: 'add', action: 'add', before: null, at: 1 }),
      line({ id: 'edit', at: 2 }),
      line({ id: 'delete', action: 'delete', after: null, at: 3 }),
      line({ id: 'undo', action: 'add', before: null, undoes: 'delete', at: 4 }),
      line({ id: 'other day', at: 5, after: { kind: 'count', n: 1, byHand: 0, day: '2026-12-24', at: 0 } }),
    ]
    expect(dayView([], lines, DAY).changes.map((l) => l.id)).toEqual(['undo', 'delete', 'edit'])
  })
})

describe('allowed numbers', () => {
  it('follows the limits of each kind', () => {
    for (const kind of ['start', 'count'] as const) expect(checkNumber(kind, 0)).toBeNull()
    for (const kind of ['new', 'died', 'found'] as const) {
      expect(checkNumber(kind, 0)).toBe('Enter 1 or more.')
      expect(checkNumber(kind, 1)).toBeNull()
    }
    expect(checkNumber('start', -1)).toBe('Enter 0 or more.')
    expect(checkNumber('eggs', -100_000)).toBeNull()
    expect(checkNumber('eggs', -100_001)).toBe('That number is too big.')
    expect(checkNumber('count', 100_000)).toBeNull()
    expect(checkNumber('count', 100_001)).toBe('That number is too big.')
    for (const wrong of [1.5, NaN, Infinity]) expect(checkNumber('count', wrong)).toBe('Enter a whole number.')
  })
})
