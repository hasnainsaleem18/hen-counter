/** The Records rules of docs/contract.md. Nothing here knows about the database or the screens. */
import { addDays, daysOfMonth } from './days.ts'
import type { Day, HenRecord, LogLine, Month, RecordKind, Snapshot, Today } from './types.ts'

export type Entry = Snapshot & { id: string; deleted?: boolean }

export const LARGEST = 100_000

const SMALLEST: Record<RecordKind, number> = { start: 0, new: 1, died: 1, count: 0, found: 1, eggs: -LARGEST }

export const KINDS = Object.keys(SMALLEST) as RecordKind[]

/** null when a record of this kind may hold the number, otherwise what to tell the person. */
export function checkNumber(kind: RecordKind, n: number): string | null {
  if (!Number.isInteger(n)) return 'Enter a whole number.'
  if (Math.abs(n) > LARGEST) return 'That number is too big.'
  if (n < SMALLEST[kind]) return `Enter ${SMALLEST[kind]} or more.`
  return null
}

export const inOrder = (a: Entry, b: Entry): number => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

const alive = <T extends Entry>(records: T[]): T[] => records.filter((r) => !r.deleted)

const sum = (records: Entry[], kind: RecordKind): number =>
  records.reduce((n, r) => (r.kind === kind && !r.deleted ? n + r.n : n), 0)

/** Can be below zero when two phones without internet both saved the same death. Screens show `shown(total)`. */
export const total = (records: Entry[]): number => sum(records, 'start') + sum(records, 'new') - sum(records, 'died')

const shown = (n: number): number => Math.max(0, n)

/** sorted: records that are not deleted, in order. count: the place of the count to start from. */
function missingSince(sorted: Entry[], count: number): number {
  const after = sorted.slice(count + 1)
  const expected = sorted[count]!.n + sum(after, 'new') - sum(after, 'died')
  return shown(total(sorted) - expected - sum(after, 'found'))
}

export function missing(records: Entry[]): number {
  const sorted = alive(records).sort(inOrder)
  const count = sorted.findLastIndex((r) => r.kind === 'count')
  return count < 0 ? 0 : missingSince(sorted, count)
}

/** Hens that the last count of the day left missing at the end of that day. No count that day: 0. */
export function missingAtEndOf(records: Entry[], day: string): number {
  const sorted = alive(records)
    .filter((r) => r.day <= day)
    .sort(inOrder)
  const count = sorted.findLastIndex((r) => r.kind === 'count' && r.day === day)
  return count < 0 ? 0 : missingSince(sorted, count)
}

export const lastCount = <T extends Entry>(records: T[]): T | undefined =>
  alive(records)
    .filter((r) => r.kind === 'count')
    .sort(inOrder)
    .at(-1)

/** Can be below zero when two phones without internet both took the same eggs away. */
export const eggSum = (records: Entry[], day: string): number =>
  sum(
    records.filter((r) => r.day === day),
    'eggs',
  )

export const eggsOn = (records: Entry[], day: string): number => shown(eggSum(records, day))

export function todayView(records: Entry[], day: string): Today {
  const count = lastCount(records)
  const week = [-6, -5, -4, -3, -2, -1, 0].map((n) => {
    const d = addDays(day, n)
    return { day: d, eggs: eggsOn(records, d) }
  })
  return {
    day,
    total: shown(total(records)),
    missing: missing(records),
    lastCount: count ? { n: count.n, at: count.at, byHand: count.byHand } : null,
    eggs: week[6]!.eggs,
    eggsYesterday: week[5]!.eggs,
    week,
  }
}

export function monthView(records: Entry[], year: number, month0: number): Month {
  const saved = alive(records)
  const days = daysOfMonth(year, month0).map((day) => ({
    day,
    eggs: eggsOn(saved, day),
    any: saved.some((r) => r.day === day),
    missing: missingAtEndOf(saved, day) > 0,
  }))
  const laid = days.filter((d) => d.eggs > 0)
  const eggs = laid.reduce((n, d) => n + d.eggs, 0)
  const best = laid.reduce<(typeof laid)[number] | null>((a, b) => (a && a.eggs >= b.eggs ? a : b), null)
  return {
    days,
    eggs,
    average: laid.length ? Math.round(eggs / laid.length) : 0,
    most: best && { day: best.day, eggs: best.eggs },
  }
}

export function dayView(records: HenRecord[], log: LogLine[], day: string): Day {
  const saved = alive(records)
    .filter((r) => r.day === day)
    .sort(inOrder)
  const eggs = saved.filter((r) => r.kind === 'eggs')
  const lastEggs = eggs.at(-1)
  return {
    day,
    total: shown(total(records.filter((r) => r.day <= day))),
    eggs: eggsOn(eggs, day),
    eggsBy: lastEggs ? { name: lastEggs.byName, at: lastEggs.at } : null,
    records: saved.filter((r) => r.kind !== 'eggs'),
    changes: log
      .filter((l) => (l.after ?? l.before)?.day === day && (l.action !== 'add' || l.undoes !== null))
      .sort((a, b) => b.at - a.at || b.rev - a.rev),
  }
}
