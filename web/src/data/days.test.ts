import { afterEach, describe, expect, it, vi } from 'vitest'
import { addDays, dayOf, daysOfMonth, endOf, isDay, msToMidnight, noonOf, startOf } from './days.ts'

afterEach(() => vi.unstubAllEnvs())

describe('days on the phone', () => {
  it('uses the local date, also just before and after midnight', () => {
    vi.stubEnv('TZ', 'Asia/Karachi')
    expect(dayOf(Date.UTC(2026, 11, 26, 18, 59, 59))).toBe('2026-12-26')
    expect(dayOf(Date.UTC(2026, 11, 26, 19, 0, 0))).toBe('2026-12-27')
  })

  it('steps over the ends of months and years', () => {
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31')
  })

  it('steps over the days when the clock changes', () => {
    vi.stubEnv('TZ', 'Europe/Berlin')
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29')
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30')
    expect(addDays('2026-10-25', 1)).toBe('2026-10-26')
    expect(addDays('2026-10-26', -1)).toBe('2026-10-25')
    expect(msToMidnight(startOf('2026-03-29'))).toBe(23 * 3600_000)
    expect(msToMidnight(startOf('2026-10-25'))).toBe(25 * 3600_000)
  })

  it('works where the clock change removes midnight', () => {
    vi.stubEnv('TZ', 'America/Santiago')
    expect(dayOf(startOf('2026-09-06'))).toBe('2026-09-06')
    expect(addDays('2026-09-05', 1)).toBe('2026-09-06')
    expect(endOf('2026-09-05')).toBe(startOf('2026-09-06') - 1)
  })

  it('knows where a day begins and ends', () => {
    expect(dayOf(startOf('2026-12-26'))).toBe('2026-12-26')
    expect(dayOf(startOf('2026-12-26') - 1)).toBe('2026-12-25')
    expect(dayOf(endOf('2026-12-26'))).toBe('2026-12-26')
    expect(dayOf(endOf('2026-12-26') + 1)).toBe('2026-12-27')
    expect(new Date(noonOf('2026-12-26')).getHours()).toBe(12)
  })

  it('lists all the days of a month', () => {
    expect(daysOfMonth(2026, 1)).toHaveLength(28)
    expect(daysOfMonth(2028, 1).at(-1)).toBe('2028-02-29')
    expect(daysOfMonth(2026, 11)[0]).toBe('2026-12-01')
    expect(daysOfMonth(2026, 11).at(-1)).toBe('2026-12-31')
  })

  it('tells real days from wrong ones', () => {
    expect(isDay('2026-12-26')).toBe(true)
    for (const wrong of ['2026-02-30', '2026-13-01', '2026-1-1', '26-12-2026', '0001-01-01', '', null, 20261226]) {
      expect(isDay(wrong)).toBe(false)
    }
  })
})
