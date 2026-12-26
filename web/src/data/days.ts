/** Days are local dates of the phone, written as YYYY-MM-DD. Every step goes through the calendar, never through 24 hours. */

const DAY = /^(\d{4})-(\d\d)-(\d\d)$/

const text = (date: Date): string =>
  [
    String(date.getFullYear()).padStart(4, '0'),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')

const at = (day: string, plusDays: number, hour: number): Date => {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number]
  return new Date(year, month - 1, date + plusDays, hour)
}

export const dayOf = (ms: number): string => text(new Date(ms))

export const addDays = (day: string, days: number): string => text(at(day, days, 12))

export const startOf = (day: string): number => at(day, 0, 0).getTime()

export const noonOf = (day: string): number => at(day, 0, 12).getTime()

export const endOf = (day: string): number => at(day, 1, 0).getTime() - 1

export const msToMidnight = (now: number): number => at(dayOf(now), 1, 0).getTime() - now

export function daysOfMonth(year: number, month0: number): string[] {
  const length = new Date(year, month0 + 1, 0).getDate()
  return Array.from({ length }, (_, i) => text(new Date(year, month0, i + 1, 12)))
}

export function isDay(value: unknown): value is string {
  return typeof value === 'string' && DAY.test(value) && addDays(value, 0) === value
}
