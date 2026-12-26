/** Everything a person can do to a shed. Each action reads, decides and writes in one step. */
import { v4 as uuid } from 'uuid'
import { change, GROWS_FOR, holds, type OpenShed, type Write } from './changes.ts'
import { dayOf, endOf, isDay, noonOf, startOf } from './days.ts'
import type { HenDb } from './db.ts'
import { orReadable, outcome, Readable } from './errors.ts'
import { checkNumber, eggSum, inOrder, LARGEST, missing, total } from './numbers.ts'
import type { Actions, HenRecord, RecordKind, Snapshot } from './types.ts'
import { undoing } from './undo.ts'

function check(kind: RecordKind, n: number): void {
  const wrong = checkNumber(kind, n)
  if (wrong) throw new Readable(wrong)
}

function checkDay(day: string): void {
  if (!isDay(day) || day > dayOf(Date.now())) throw new Readable('Choose today or an earlier day.')
}

const youHave = (hens: number): string =>
  hens <= 0 ? 'You have no hens.' : `You only have ${hens === 1 ? '1 hen' : `${hens} hens`}.`

const add = (kind: RecordKind, n: number, at: number, more: Partial<Snapshot> = {}): Write => ({
  recordId: uuid(),
  data: { kind, n, byHand: 0, day: dayOf(Date.now()), at, ...more },
})

/** Writes, unless it would leave fewer than no hens. A total that is already below zero may still get better. */
async function writeKeepingTotal(shed: OpenShed, writes: Write[]): Promise<void> {
  const records = await shed.records()
  const written = new Set(writes.map((w) => w.recordId))
  const after = [
    ...records.filter((r) => !written.has(r.id)),
    ...writes.flatMap((w) => (w.data ? [{ id: w.recordId, ...w.data }] : [])),
  ]
  if (total(after) < Math.min(0, total(records))) throw new Readable('Your total would go below zero.')
  await shed.write(writes)
}

/** The difference goes to the server, not the result, so eggs that two phones add without internet are both counted. */
async function eggsTo(shed: OpenShed, day: string, target: (now: number) => number): Promise<void> {
  const sum = eggSum(await shed.recordsOfDay(day), day)
  const wanted = Math.max(0, target(Math.max(0, sum)))
  if (wanted > LARGEST) throw new Readable('That number is too big.')
  if (wanted === Math.max(0, sum)) return
  const n = wanted - sum
  if (await shed.grow(day, n)) return
  const at = Date.now()
  await shed.write([{ ...add('eggs', n, at, { day }), growsUntil: at + GROWS_FOR }])
}

/**
 * The time of something forgotten on an earlier day. Deaths go before the first count of that day and new hens after
 * everything, so that filling in the past explains missing hens and never invents them.
 */
function timeOn(day: string, kind: RecordKind, records: HenRecord[]): number {
  const saved = records.filter((r) => !r.deleted && r.kind !== 'eggs').sort(inOrder)
  const firstCount = saved.find((r) => r.kind === 'count')
  const last = saved.at(-1)
  const time =
    kind === 'died'
      ? Math.min(noonOf(day), firstCount ? firstCount.at - 1 : Infinity)
      : Math.max(noonOf(day), last ? last.at + 1 : 0)
  return Math.min(Math.max(time, startOf(day)), endOf(day))
}

/**
 * More hens than the records say: a new start record with the difference. Fewer: the difference comes off the start
 * records, newest first, and then off the new hens, newest first. Those always hold enough, because
 * start + new = total + died, so every number from 0 up can be reached.
 */
function correction(records: HenRecord[], wanted: number, at: number): Write[] {
  let less = total(records) - wanted
  if (less < 0) {
    check('start', -less)
    return [add('start', -less, at)]
  }
  const newest = records.filter((r) => !r.deleted).sort((a, b) => inOrder(b, a))
  const writes: Write[] = []
  for (const record of [...newest.filter((r) => r.kind === 'start'), ...newest.filter((r) => r.kind === 'new')]) {
    const off = Math.min(less, record.n)
    if (off === 0) continue
    less -= off
    const n = record.n - off
    writes.push({ recordId: record.id, data: checkNumber(record.kind, n) ? null : { ...holds(record)!, n } })
  }
  return writes
}

/** saved is called after every write, with the time in ms that sync should wait because more taps may follow. */
export function makeActions(db: HenDb, shedId: string, saved: (wait: number) => void): Actions {
  const save = async <T>(work: (shed: OpenShed) => Promise<T>, wait = 0): Promise<T> => {
    const value = await change(db, shedId, work)
    saved(wait)
    return value
  }

  return {
    addEggs: (delta, day = dayOf(Date.now())) =>
      orReadable(async () => {
        check('eggs', delta)
        checkDay(day)
        await save((shed) => eggsTo(shed, day, (now) => now + delta), GROWS_FOR)
      }),

    setEggs: (day, eggs) =>
      orReadable(async () => {
        check('count', eggs)
        checkDay(day)
        await save((shed) => eggsTo(shed, day, () => eggs), GROWS_FOR)
      }),

    addHens: (n) =>
      orReadable(async () => {
        check('new', n)
        await save(async (shed) => shed.write([add('new', n, await shed.nextAt())]))
      }),

    hensDied: (n, amongMissing = 0) =>
      orReadable(async () => {
        check('died', n)
        check('count', amongMissing)
        await save(async (shed) => {
          const records = await shed.records()
          if (n > total(records)) throw new Readable(youHave(total(records)))
          const found = Math.min(n, amongMissing, missing(records))
          const at = await shed.nextAt()
          await shed.write([add('died', n, at), ...(found ? [add('found', found, at + 1)] : [])])
        })
      }),

    foundHens: (n) =>
      orReadable(async () => {
        check('found', n)
        await save(async (shed) => {
          const found = Math.min(n, missing(await shed.records()))
          if (found) await shed.write([add('found', found, await shed.nextAt())])
        })
      }),

    saveCount: ({ hens: n, byHand, eggs, extra = 0 }) =>
      orReadable(async () => {
        for (const number of [n, byHand, eggs, extra]) check('count', number)
        return save(async (shed) => {
          const at = await shed.nextAt()
          const day = dayOf(Date.now())
          const laid = eggSum(await shed.recordsOfDay(day), day)
          await shed.write([
            ...(extra ? [add('new', extra, at)] : []),
            add('count', n, at + 1, { byHand: Math.min(byHand, n) }),
            ...(eggs > Math.max(0, laid) ? [add('eggs', eggs - laid, at)] : []),
          ])
          return missing(await shed.records())
        })
      }),

    addFor: (day, kind, n) =>
      outcome(async () => {
        checkDay(day)
        check(kind === 'eggs' ? 'new' : kind, n)
        if (kind === 'eggs') return save((shed) => eggsTo(shed, day, (now) => now + n), GROWS_FOR)
        return save(async (shed) => {
          const isToday = day === dayOf(Date.now())
          const at = isToday ? await shed.nextAt() : timeOn(day, kind, await shed.recordsOfDay(day))
          await writeKeepingTotal(shed, [add(kind, n, at, { day })])
        })
      }),

    edit: (recordId, n) =>
      outcome(() =>
        save(async (shed) => {
          const now = holds(await shed.record(recordId))
          if (!now) throw new Readable('This record was deleted.')
          check(now.kind, n)
          if (now.n === n) return
          await writeKeepingTotal(shed, [
            { recordId, data: { ...now, n, byHand: Math.min(now.byHand, Math.max(0, n)) } },
          ])
        }),
      ),

    remove: (recordId) =>
      outcome(() =>
        save(async (shed) => {
          if (holds(await shed.record(recordId))) await writeKeepingTotal(shed, [{ recordId, data: null }])
        }),
      ),

    undo: (changeId) => outcome(() => save(async (shed) => writeKeepingTotal(shed, [await undoing(shed, changeId)]))),

    correctTotal: (wanted) =>
      outcome(async () => {
        check('start', wanted)
        await save(async (shed) => shed.write(correction(await shed.records(), wanted, await shed.nextAt())))
      }),
  }
}
