/** Everything a person can do to a shed. Each action reads, decides and writes in one step. */
import { v4 as uuid } from 'uuid'
import { change, GROWS_FOR, holds, type OpenShed, type Write } from './changes.ts'
import { dayOf, endOf, isDay, noonOf } from './days.ts'
import type { HenDb } from './db.ts'
import { orReadable, outcome, Readable } from './errors.ts'
import { checkNumber, eggSum, LARGEST, lastCount } from './numbers.ts'
import type { Actions, HenRecord, RecordKind, Snapshot } from './types.ts'

function check(kind: RecordKind, n: number): void {
  const wrong = checkNumber(kind, n)
  if (wrong) throw new Readable(wrong)
}

function checkDay(day: string): void {
  if (!isDay(day) || day > dayOf(Date.now())) throw new Readable('Choose today or an earlier day.')
}

const add = (kind: RecordKind, n: number, at: number, more: Partial<Snapshot> = {}): Write => ({
  recordId: uuid(),
  data: { kind, n, byHand: 0, day: dayOf(Date.now()), at, ...more },
})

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
 * The time of a count that was forgotten on an earlier day: noon, or just after the last count there, because what was
 * entered last should be the number of that day. An earlier day is over, so its end is never in the future. Eggs do not
 * matter here: theirs is the time when they were entered, which can be days later.
 */
function timeOn(day: string, records: HenRecord[]): number {
  const last = lastCount(records)
  return Math.min(Math.max(noonOf(day), last ? last.at + 1 : 0), endOf(day))
}

/** saved is called after every write, with the time in ms that sync should wait because more taps may follow. */
export function makeActions(db: HenDb, shedId: string, saved: (wait: number) => void): Actions {
  const save = async (work: (shed: OpenShed) => Promise<void>, wait = 0): Promise<void> => {
    await change(db, shedId, work)
    saved(wait)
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

    saveCount: ({ hens, byHand, eggs }) =>
      orReadable(async () => {
        for (const number of [hens, byHand, eggs]) check('count', number)
        await save(async (shed) => {
          const at = await shed.nextAt()
          const day = dayOf(Date.now())
          const laid = eggSum(await shed.recordsOfDay(day), day)
          await shed.write([
            add('count', hens, at, { byHand: Math.min(byHand, hens) }),
            ...(eggs > Math.max(0, laid) ? [add('eggs', eggs - laid, at)] : []),
          ])
        })
      }),

    addFor: (day, kind, n) =>
      outcome(async () => {
        checkDay(day)
        check(kind, n)
        if (kind === 'eggs') {
          if (n < 1) throw new Readable('Enter 1 or more.')
          return save((shed) => eggsTo(shed, day, (now) => now + n), GROWS_FOR)
        }
        return save(async (shed) => {
          const isToday = day === dayOf(Date.now())
          const at = isToday ? await shed.nextAt() : timeOn(day, await shed.recordsOfDay(day))
          await shed.write([add(kind, n, at, { day })])
        })
      }),

    edit: (recordId, n) =>
      outcome(() =>
        save(async (shed) => {
          const now = holds(await shed.record(recordId))
          if (!now) throw new Readable('This record was deleted.')
          check(now.kind, n)
          if (now.n === n) return
          await shed.write([{ recordId, data: { ...now, n, byHand: Math.min(now.byHand, Math.max(0, n)) } }])
        }),
      ),

    remove: (recordId) =>
      outcome(() =>
        save(async (shed) => {
          if (holds(await shed.record(recordId))) await shed.write([{ recordId, data: null }])
        }),
      ),
  }
}
