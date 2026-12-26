import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeActions } from './actions.ts'
import { GROWS_FOR } from './changes.ts'
import { addDays, dayOf, endOf, noonOf } from './days.ts'
import type { HenDb } from './db.ts'
import { dayView, eggsOn, eggSum, inOrder, lastCount } from './numbers.ts'
import { newShed, recordsOf } from './testing/shed.ts'
import type { Actions, HenRecord } from './types.ts'

let db: HenDb
let shedId: string
let act: Actions
const saved = vi.fn()

const today = () => dayOf(Date.now())
const records = () => recordsOf(db, shedId)
const eggsToday = async () => eggsOn(await records(), today())
const count = (hens: number) => act.saveCount({ hens, byHand: 0, eggs: 0 })
const only = async (kind: HenRecord['kind']) => (await records()).filter((r) => r.kind === kind).sort(inOrder)
const says = (message: string) => ({ ok: false, message })

/** Moves only the clock of Date; timers stay real because the database needs them. */
const clock = (ms: number) => vi.setSystemTime(ms)

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 26, 15, 30) })
  saved.mockClear()
  ;({ db, shedId } = await newShed())
  act = makeActions(db, shedId, saved)
})
afterEach(() => vi.useRealTimers())

describe('eggs', () => {
  it('adds and takes away, but never below nothing', async () => {
    await act.addEggs(3)
    await act.addEggs(-1)
    expect(await eggsToday()).toBe(2)
    await act.addEggs(-5)
    expect(await eggsToday()).toBe(0)
    await act.addEggs(-1)
    expect(eggSum(await records(), today())).toBe(0)
  })

  it('makes one change out of ten quick taps', async () => {
    for (let i = 0; i < 10; i += 1) {
      await act.addEggs(1)
      clock(Date.now() + 1000)
    }
    expect(await only('eggs')).toMatchObject([{ n: 10 }])
    expect(await db.outbox.count()).toBe(1)
    expect(saved).toHaveBeenLastCalledWith(GROWS_FOR)
  })

  it('makes one change even when the taps arrive at the same moment', async () => {
    await Promise.all(Array.from({ length: 10 }, () => act.addEggs(1)))
    expect(await only('eggs')).toMatchObject([{ n: 10 }])
  })

  it('starts a new change after a pause, and after the last one was sent', async () => {
    await act.addEggs(1)
    clock(Date.now() + GROWS_FOR + 1)
    await act.addEggs(1)
    await db.outbox.toCollection().modify({ tried: true })
    await act.addEggs(1)
    expect((await only('eggs')).map((r) => r.n)).toEqual([1, 1, 1])
  })

  it('shows the next egg even when two phones had taken the same eggs away', async () => {
    await act.addEggs(3)
    await db.records
      .where({ shedId, day: today() })
      .filter((r) => r.kind === 'eggs')
      .modify({ n: -3 })
    await db.outbox.toCollection().modify({ tried: true })
    await act.addEggs(1)
    expect(await eggsToday()).toBe(1)
  })

  it('sets the eggs of a day with the difference', async () => {
    await act.addEggs(3, '2026-12-20')
    await db.outbox.toCollection().modify({ tried: true })
    await act.setEggs('2026-12-20', 10)
    await act.setEggs('2026-12-20', 10)
    expect((await only('eggs')).map((r) => r.n).sort()).toEqual([3, 7])
    await act.setEggs('2026-12-20', 0)
    expect(eggsOn(await records(), '2026-12-20')).toBe(0)
  })

  it('refuses numbers and days that make no sense', async () => {
    await expect(act.addEggs(1.5)).rejects.toThrow('Enter a whole number.')
    await expect(act.setEggs(today(), -1)).rejects.toThrow('Enter 0 or more.')
    await expect(act.setEggs(today(), 100_001)).rejects.toThrow('That number is too big.')
    await expect(act.addEggs(1, '2026-12-27')).rejects.toThrow('Choose today or an earlier day.')
    await expect(act.addEggs(1, '2026-02-30')).rejects.toThrow('Choose today or an earlier day.')
  })
})

describe('saving a count', () => {
  it('keeps how many were added by hand, and returns nothing', async () => {
    expect(await act.saveCount({ hens: 56, byHand: 4, eggs: 0 })).toBeUndefined()
    expect(await only('count')).toMatchObject([{ n: 56, byHand: 4, day: '2026-12-26', at: Date.now() }])
    expect(await only('eggs')).toEqual([])
    expect(saved).toHaveBeenLastCalledWith(0)
  })

  it('takes the larger number of eggs, never the sum', async () => {
    await act.addEggs(5)
    await act.saveCount({ hens: 58, byHand: 0, eggs: 3 })
    expect(await eggsToday()).toBe(5)
    await act.saveCount({ hens: 58, byHand: 0, eggs: 8 })
    expect(await eggsToday()).toBe(8)
  })

  it('can be a count of no hens, but not of half a hen', async () => {
    await count(0)
    expect(lastCount(await records())?.n).toBe(0)
    await expect(count(1.5)).rejects.toThrow('Enter a whole number.')
    await expect(count(-1)).rejects.toThrow('Enter 0 or more.')
  })

  it('is the last count even when an earlier one came from a phone with a fast clock', async () => {
    await count(50)
    await db.records.where({ shedId, day: today() }).modify({ at: Date.now() + 600_000 })
    await count(58)
    expect(lastCount(await records())?.n).toBe(58)
  })
})

describe('something forgotten on an earlier day', () => {
  const day = '2026-12-24'
  const hensOn = async (d: string) => dayView(await db.records.where({ shedId, day: d }).toArray(), d).hens

  it('is saved on that day, a count at noon', async () => {
    expect(await act.addFor(day, 'eggs', 7)).toEqual({ ok: true, value: undefined })
    expect(await act.addFor(day, 'count', 55)).toEqual({ ok: true, value: undefined })
    expect(eggsOn(await records(), day)).toBe(7)
    expect(await only('count')).toMatchObject([{ n: 55, byHand: 0, day, at: noonOf(day) }])
  })

  it('comes after the counts that are there, so it is the number of that day', async () => {
    clock(new Date(2026, 11, 24, 18, 0).getTime())
    await count(56)
    clock(new Date(2026, 11, 26, 9, 0).getTime())
    await act.addFor(day, 'count', 57)
    await act.addFor(day, 'count', 58)
    const [first, ...later] = await only('count')
    expect(later.map((r) => [r.n, r.at - first!.at])).toEqual([
      [57, 1],
      [58, 2],
    ])
    expect(await hensOn(day)).toBe(58)
  })

  it('does not become the last count of the shed', async () => {
    await count(50)
    await act.addFor(day, 'count', 57)
    expect(lastCount(await records())?.n).toBe(50)
  })

  it('stays inside the day when other counts are at its very ends', async () => {
    await act.addFor(day, 'count', 58)
    for (const at of [endOf(addDays(day, -1)) + 1, endOf(day)]) {
      await db.records.where({ shedId, day }).modify({ at })
      await act.addFor(day, 'count', 57)
      for (const r of await only('count')) expect(dayOf(r.at)).toBe(day)
    }
  })

  it('is never in the future, also just after midnight', async () => {
    clock(new Date(2026, 11, 26, 0, 0, 1).getTime())
    await act.addFor('2026-12-25', 'count', 57)
    for (const r of await only('count')) expect(r.at).toBeLessThan(Date.now())
    await act.addFor(today(), 'count', 58)
    expect(lastCount(await records())).toMatchObject({ n: 58, at: Date.now() })
  })

  it('today counts as now', async () => {
    await count(58)
    await act.addFor(today(), 'count', 57)
    expect(await hensOn(today())).toBe(57)
  })

  it('refuses the future and wrong numbers', async () => {
    expect(await act.addFor('2026-12-27', 'eggs', 1)).toEqual(says('Choose today or an earlier day.'))
    expect(await act.addFor(day, 'eggs', 0)).toEqual(says('Enter 1 or more.'))
    expect(await act.addFor(day, 'eggs', -1)).toEqual(says('Enter 1 or more.'))
    expect(await act.addFor(day, 'count', -1)).toEqual(says('Enter 0 or more.'))
    expect(await db.outbox.count()).toBe(0)
  })
})

describe('edit and remove', () => {
  it('changes the number and keeps day and time', async () => {
    await act.saveCount({ hens: 50, byHand: 5, eggs: 0 })
    const [count] = await only('count')
    clock(Date.now() + 90 * 3600_000)
    expect(await act.edit(count!.id, 57)).toMatchObject({ ok: true })
    expect(await only('count')).toMatchObject([{ n: 57, byHand: 5, day: count!.day, at: count!.at }])
    await act.edit(count!.id, 3)
    expect(await only('count')).toMatchObject([{ n: 3, byHand: 3 }])
  })

  it('does not write a change when the number is the same', async () => {
    await count(58)
    const [first] = await only('count')
    expect(await act.edit(first!.id, 58)).toMatchObject({ ok: true })
    expect(await db.outbox.count()).toBe(1)
  })

  it('says so when the number is wrong or the record is gone', async () => {
    await count(50)
    const [first] = await only('count')
    expect(await act.edit(first!.id, -1)).toEqual(says('Enter 0 or more.'))
    expect(await act.edit('nothing', 1)).toEqual(says('This record was deleted.'))
    expect(await act.remove(first!.id)).toMatchObject({ ok: true })
    expect(lastCount(await records())).toBeUndefined()
    expect(await act.edit(first!.id, 1)).toEqual(says('This record was deleted.'))
    expect(await act.remove(first!.id)).toMatchObject({ ok: true })
    expect(await db.outbox.count()).toBe(2)
  })
})

describe('when the phone refuses to save', () => {
  const full = () => new DOMException('full', 'QuotaExceededError')
  const words = 'The phone could not save this. Free some space, or leave private browsing.'

  it('says so in words, and nothing is half saved', async () => {
    vi.spyOn(db.outbox, 'bulkAdd').mockRejectedValue(full())
    await expect(count(2)).rejects.toThrow(words)
    expect(await act.addFor(today(), 'count', 70)).toEqual(says(words))
    expect(await records()).toEqual([])
    expect(saved).not.toHaveBeenCalled()
  })
})

describe('a day far back', () => {
  it('can still be filled in', async () => {
    const old = addDays(today(), -400)
    await act.setEggs(old, 12)
    expect(eggsOn(await records(), old)).toBe(12)
  })
})
