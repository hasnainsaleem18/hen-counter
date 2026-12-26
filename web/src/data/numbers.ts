/** The Records rules of docs/contract.md. Nothing here knows about the database or the screens. */
import { addDays, daysOfMonth } from './days.ts'
import type { Day, HenRecord, Month, RecordKind, Snapshot, Today } from './types.ts'

export type Entry = Snapshot & { id: string; deleted?: boolean }

export const LARGEST = 100_000

const SMALLEST: Record<RecordKind, number> = { count: 0, eggs: -LARGEST }

export const KINDS = Object.keys(SMALLEST) as RecordKind[]

/** null when a record of this kind may hold the number, otherwise what to tell the person. */
export function checkNumber(kind: RecordKind, n: number): string | null {
  if (!Number.isInteger(n)) return 'Enter a whole number.'
  if (Math.abs(n) > LARGEST) return 'That number is too big.'
  if (n < SMALLEST[kind]) return `Enter ${SMALLEST[kind]} or more.`
  return null
}

export const inOrder = (a: Entry, b: Entry): number => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

/** The records of this kind that are not deleted, first to last. */
const saved = <T extends Entry>(records: T[], kind: RecordKind): T[] =>
  records.filter((r) => r.kind === kind && !r.deleted).sort(inOrder)

export const lastCount = <T extends Entry>(records: T[]): T | undefined => saved(records, 'count').at(-1)

/** Can be below zero when two phones without internet both took the same eggs away. */
export const eggSum = (records: Entry[], day: string): number =>
  records.reduce((n, r) => (r.kind === 'eggs' && r.day === day && !r.deleted ? n + r.n : n), 0)

export const eggsOn = (records: Entry[], day: string): number => Math.max(0, eggSum(records, day))

export function todayView(records: Entry[], day: string): Today {
  const count = lastCount(records)
  return {
    day,
    lastCount: count ? { n: count.n, at: count.at, byHand: count.byHand } : null,
    eggs: eggsOn(records, day),
    eggsYesterday: eggsOn(records, addDays(day, -1)),
  }
}

export function monthView(records: Entry[], year: number, month0: number): Month {
  const days = daysOfMonth(year, month0).map((day) => {
    const ofDay = records.filter((r) => r.day === day)
    return {
      day,
      hens: lastCount(ofDay)?.n ?? null,
      eggs: saved(ofDay, 'eggs').length > 0 ? eggsOn(ofDay, day) : null,
    }
  })
  const laid = days.map((d) => d.eggs ?? 0).filter((n) => n > 0)
  const eggs = laid.reduce((sum, n) => sum + n, 0)
  return { days, eggs, average: laid.length ? Math.round(eggs / laid.length) : 0 }
}

/** records: those of that day. */
export function dayView(records: HenRecord[], day: string): Day {
  const counts = saved(records, 'count')
  return {
    day,
    hens: counts.at(-1)?.n ?? null,
    eggs: eggsOn(records, day),
    eggsAt: saved(records, 'eggs').at(-1)?.at ?? null,
    counts,
  }
}
