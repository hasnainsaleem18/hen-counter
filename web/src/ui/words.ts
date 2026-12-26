/** Numbers, dates and times in the words the screens use. A day is always `YYYY-MM-DD`, in the time of the phone. */

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

/** month: 0 to 11 */
export interface YearMonth {
  year: number
  month: number
}

const two = (n: number) => String(n).padStart(2, '0')
const dateOf = (day: string) => new Date(`${day}T12:00:00`)

export const number = (n: number) => n.toLocaleString('en')
export const countOf = (n: number, one: string, many = `${one}s`) => `${number(n)} ${n === 1 ? one : many}`

export const dayOf = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`

export function isDay(text: string): boolean {
  if (!/^\d{4}-\d\d-\d\d$/.test(text)) return false
  const date = dateOf(text)
  return !Number.isNaN(date.getTime()) && dayOf(date) === text
}

export function dayAfter(day: string, days: number): string {
  const date = dateOf(day)
  date.setDate(date.getDate() + days)
  return dayOf(date)
}

export const weekday = (day: string) => WEEKDAYS[dateOf(day).getDay()] ?? ''
export const shortDay = (day: string) => weekday(day).slice(0, 3)
/** How many days after Monday, 0 to 6. */
export const daysAfterMonday = (day: string) => (dateOf(day).getDay() + 6) % 7
export const longDate = (day: string) => `${dateOf(day).getDate()} ${MONTHS[dateOf(day).getMonth()]}`
export const dayAndDate = (day: string) => `${weekday(day)} ${longDate(day)}`

export const monthOf = (day: string): YearMonth => ({
  year: Number(day.slice(0, 4)),
  month: Number(day.slice(5, 7)) - 1,
})
export const monthKey = ({ year, month }: YearMonth) => `${year}-${two(month + 1)}`
export const monthAfter = ({ year, month }: YearMonth, months: number): YearMonth => {
  const all = year * 12 + month + months
  return { year: Math.floor(all / 12), month: ((all % 12) + 12) % 12 }
}
export const monthName = ({ year, month }: YearMonth, today: string) =>
  year === monthOf(today).year ? (MONTHS[month] ?? '') : `${MONTHS[month]} ${year}`

export function clock(at: number): string {
  const date = new Date(at)
  const hours = date.getHours()
  return `${hours % 12 || 12}:${two(date.getMinutes())} ${hours < 12 ? 'am' : 'pm'}`
}

export function whenSeen(at: number, today: string): string {
  const day = dayOf(new Date(at))
  if (day === today) return `at ${clock(at)}`
  if (day === dayAfter(today, -1)) return `yesterday at ${clock(at)}`
  return `on ${longDate(day)}`
}

export function ago(at: number, now: number): string {
  const minutes = Math.floor((now - at) / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${countOf(minutes, 'minute')} ago`
  if (minutes < 24 * 60) return `${countOf(Math.floor(minutes / 60), 'hour')} ago`
  return `on ${longDate(dayOf(new Date(at)))}`
}
