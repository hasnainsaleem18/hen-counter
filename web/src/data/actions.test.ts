import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeActions } from './actions.ts'
import { GROWS_FOR } from './changes.ts'
import { addDays, dayOf, endOf, startOf } from './days.ts'
import type { HenDb } from './db.ts'
import { eggsOn, eggSum, lastCount, missing, missingAtEndOf, total } from './numbers.ts'
import { newShed, recordsOf } from './testing/shed.ts'
import type { Actions, HenRecord, LogLine } from './types.ts'

let db: HenDb
let shedId: string
let act: Actions
const saved = vi.fn()

async function open(hens: number | null = 58) {
  ;({ db, shedId } = await newShed(hens))
  act = makeActions(db, shedId, saved)
}

const today = () => dayOf(Date.now())
const records = () => recordsOf(db, shedId)
const numbers = async () => {
  const list = await records()
  return { total: total(list), missing: missing(list), eggs: eggsOn(list, today()) }
}
const lines = async (): Promise<LogLine[]> =>
  Promise.all((await db.outbox.toArray()).map(async (w) => (await db.log.get([shedId, w.id]))!))
const lastLine = async () => (await lines()).at(-1)!
const only = async (kind: HenRecord['kind']) => (await records()).filter((r) => r.kind === kind)
const says = (message: string) => ({ ok: false, message })

/** Moves only the clock of Date; timers stay real because the database needs them. */
const clock = (ms: number) => vi.setSystemTime(ms)

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 26, 15, 30) })
  saved.mockClear()
  await open()
})
afterEach(() => vi.useRealTimers())

describe('eggs', () => {
  it('adds and takes away, but never below nothing', async () => {
    await act.addEggs(3)
    await act.addEggs(-1)
    expect((await numbers()).eggs).toBe(2)
    await act.addEggs(-5)
    expect((await numbers()).eggs).toBe(0)
    await act.addEggs(-1)
    expect(eggSum(await records(), today())).toBe(0)
  })

  it('makes one change out of ten quick taps', async () => {
    for (let i = 0; i < 10; i += 1) {
      await act.addEggs(1)
      clock(Date.now() + 1000)
    }
    expect(await only('eggs')).toMatchObject([{ n: 10 }])
    expect(await db.outbox.count()).toBe(2)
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
    expect((await numbers()).eggs).toBe(1)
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

describe('hens', () => {
  it('come, die and are found again', async () => {
    await act.addHens(5)
    await act.hensDied(3)
    expect(await numbers()).toMatchObject({ total: 60, missing: 0 })
    await act.saveCount({ hens: 56, byHand: 0, eggs: 0 })
    await act.foundHens(1)
    expect(await numbers()).toMatchObject({ total: 60, missing: 3 })
  })

  it('that died can be some of the missing ones', async () => {
    await act.saveCount({ hens: 54, byHand: 0, eggs: 0 })
    await act.hensDied(3, 2)
    expect(await numbers()).toMatchObject({ total: 55, missing: 2 })
    await act.hensDied(1, 9)
    expect(await numbers()).toMatchObject({ total: 54, missing: 1 })
  })

  it('cannot die when there are none left', async () => {
    await expect(act.hensDied(59)).rejects.toThrow('You only have 58 hens.')
    await act.hensDied(57)
    await expect(act.hensDied(2)).rejects.toThrow('You only have 1 hen.')
    await act.hensDied(1)
    await expect(act.hensDied(1)).rejects.toThrow('You have no hens.')
    await expect(act.hensDied(0)).rejects.toThrow('Enter 1 or more.')
  })

  it('are not found when none are missing', async () => {
    await act.foundHens(2)
    expect(await only('found')).toHaveLength(0)
    await act.saveCount({ hens: 57, byHand: 0, eggs: 0 })
    await act.foundHens(5)
    expect(await only('found')).toMatchObject([{ n: 1 }])
  })
})

describe('saving a count', () => {
  it('returns how many are missing and keeps how many were added by hand', async () => {
    expect(await act.saveCount({ hens: 56, byHand: 4, eggs: 0 })).toBe(2)
    expect(await only('count')).toMatchObject([{ n: 56, byHand: 4, day: '2026-12-26' }])
    expect(await act.saveCount({ hens: 60, byHand: 0, eggs: 0 })).toBe(0)
  })

  it('takes the larger number of eggs, never the sum', async () => {
    await act.addEggs(5)
    await act.saveCount({ hens: 58, byHand: 0, eggs: 3 })
    expect((await numbers()).eggs).toBe(5)
    await act.saveCount({ hens: 58, byHand: 0, eggs: 8 })
    expect((await numbers()).eggs).toBe(8)
  })

  it('adds the new hens before the count, so none are missing', async () => {
    expect(await act.saveCount({ hens: 63, byHand: 0, eggs: 0, extra: 5 })).toBe(0)
    expect(await numbers()).toMatchObject({ total: 63, missing: 0 })
    const [count] = await only('count')
    const [extra] = await only('new')
    expect(count!.at).toBeGreaterThan(extra!.at)
  })

  it('is the last count even when an earlier one came from a phone with a fast clock', async () => {
    await act.saveCount({ hens: 50, byHand: 0, eggs: 0 })
    await db.records
      .where({ shedId, day: today() })
      .filter((r) => r.kind === 'count')
      .modify({ at: Date.now() + 600_000 })
    await act.saveCount({ hens: 58, byHand: 0, eggs: 0 })
    expect(lastCount(await records())?.n).toBe(58)
    expect((await numbers()).missing).toBe(0)
  })
})

describe('something forgotten on an earlier day', () => {
  const day = '2026-12-24'

  it('is saved on that day', async () => {
    expect(await act.addFor(day, 'died', 2)).toEqual({ ok: true, value: undefined })
    expect(await act.addFor(day, 'eggs', 7)).toMatchObject({ ok: true })
    expect(await act.addFor(day, 'count', 55)).toMatchObject({ ok: true })
    const list = await records()
    expect(eggsOn(list, day)).toBe(7)
    expect(total(list)).toBe(56)
    expect(list.filter((r) => r.day === day)).toHaveLength(3)
    for (const r of [...(await only('died')), ...(await only('count'))]) expect(dayOf(r.at)).toBe(day)
  })

  it('does not make hens look missing', async () => {
    await open(null)
    clock(new Date(2026, 11, 24, 18, 0).getTime())
    act = makeActions(db, shedId, saved)
    await act.correctTotal(58)
    await act.saveCount({ hens: 56, byHand: 0, eggs: 0 })
    clock(new Date(2026, 11, 26, 9, 0).getTime())
    await act.addFor(day, 'new', 5)
    expect(missingAtEndOf(await records(), day)).toBe(2)
    await act.addFor(day, 'died', 2)
    expect(missingAtEndOf(await records(), day)).toBe(0)
    expect((await numbers()).missing).toBe(0)
  })

  it('stays inside the day when other records are at its very ends', async () => {
    await act.addFor(day, 'count', 58)
    await db.records.where({ shedId, day }).modify({ at: startOf(day) })
    await act.addFor(day, 'died', 1)
    await db.records.where({ shedId, day }).modify({ at: endOf(day) })
    await act.addFor(day, 'count', 57)
    for (const r of (await records()).filter((x) => x.day === day)) expect(dayOf(r.at)).toBe(day)
  })

  it('today counts as now', async () => {
    await act.saveCount({ hens: 58, byHand: 0, eggs: 0 })
    await act.addFor(today(), 'count', 57)
    expect((await numbers()).missing).toBe(1)
  })

  it('refuses the future, wrong numbers and a total below zero', async () => {
    expect(await act.addFor('2026-12-27', 'eggs', 1)).toEqual(says('Choose today or an earlier day.'))
    expect(await act.addFor(day, 'eggs', 0)).toEqual(says('Enter 1 or more.'))
    expect(await act.addFor(day, 'died', 59)).toEqual(says('Your total would go below zero.'))
    expect(await db.outbox.count()).toBe(1)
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
    const [start] = await only('start')
    expect(await act.edit(start!.id, 58)).toMatchObject({ ok: true })
    expect(await db.outbox.count()).toBe(1)
  })

  it('never lets the total go below zero', async () => {
    await act.hensDied(50)
    const [start] = await only('start')
    const [died] = await only('died')
    const below = says('Your total would go below zero.')
    expect(await act.edit(start!.id, 49)).toEqual(below)
    expect(await act.edit(died!.id, 59)).toEqual(below)
    expect(await act.remove(start!.id)).toEqual(below)
    expect(await numbers()).toMatchObject({ total: 8 })
  })

  it('still allows a change that makes a total below zero better', async () => {
    await act.hensDied(58)
    await db.records
      .where('shedId')
      .equals(shedId)
      .filter((r) => r.kind === 'died')
      .modify({ n: 60 })
    const [died] = await only('died')
    expect(await act.edit(died!.id, 59)).toMatchObject({ ok: true })
  })

  it('says so when the number is wrong or the record is gone', async () => {
    const [start] = await only('start')
    expect(await act.edit(start!.id, -1)).toEqual(says('Enter 0 or more.'))
    expect(await act.edit('nothing', 1)).toEqual(says('This record was deleted.'))
    await act.saveCount({ hens: 50, byHand: 0, eggs: 0 })
    const [count] = await only('count')
    expect(await act.remove(count!.id)).toMatchObject({ ok: true })
    expect((await numbers()).missing).toBe(0)
    expect(await act.edit(count!.id, 1)).toEqual(says('This record was deleted.'))
    expect(await act.remove(count!.id)).toMatchObject({ ok: true })
  })
})

describe('undo', () => {
  it('takes back an addition, and an undo can be undone', async () => {
    await act.hensDied(3)
    const died = await lastLine()
    expect(await act.undo(died.id)).toMatchObject({ ok: true })
    expect((await numbers()).total).toBe(58)
    const undo = await lastLine()
    expect(undo).toMatchObject({ action: 'delete', undoes: died.id })

    expect(await act.undo(died.id)).toEqual(says('This was already undone.'))
    expect(await act.undo(undo.id)).toMatchObject({ ok: true })
    expect((await numbers()).total).toBe(55)
    expect(await lastLine()).toMatchObject({ action: 'add', undoes: undo.id })
    expect(await act.undo(died.id)).toMatchObject({ ok: true })
    expect((await numbers()).total).toBe(58)
  })

  it('takes back an edit and a delete', async () => {
    await act.saveCount({ hens: 50, byHand: 5, eggs: 0 })
    const [count] = await only('count')
    await act.edit(count!.id, 3)
    await act.undo((await lastLine()).id)
    expect(await only('count')).toMatchObject([{ n: 50, byHand: 5 }])
    await act.remove(count!.id)
    await act.undo((await lastLine()).id)
    expect(await only('count')).toMatchObject([{ n: 50, deleted: false }])
  })

  it('takes back eggs with the opposite, not more than there are', async () => {
    await act.addEggs(5)
    const five = await lastLine()
    await act.undo(five.id)
    expect((await numbers()).eggs).toBe(0)
    expect((await only('eggs')).map((r) => r.n).sort()).toEqual([-5, 5])
    const undo = await lastLine()
    expect(undo).toMatchObject({ action: 'add', undoes: five.id })
    await act.undo(undo.id)
    expect((await numbers()).eggs).toBe(5)

    await act.setEggs(today(), 2)
    await act.undo(five.id)
    expect(eggSum(await records(), today())).toBe(0)
  })

  it('says so when there are no eggs left to take back', async () => {
    await act.addEggs(5)
    const five = await lastLine()
    clock(Date.now() + GROWS_FOR + 1)
    await act.setEggs(today(), 0)
    expect(await act.undo(five.id)).toEqual(says('There are no eggs left to take back on that day.'))
  })

  it('does not let quick taps change an undo or what was undone', async () => {
    await act.addEggs(1)
    await act.undo((await lastLine()).id)
    await act.addEggs(1)
    expect((await only('eggs')).map((r) => r.n).sort()).toEqual([-1, 1, 1])
  })

  it('asks to undo the later change first', async () => {
    await act.saveCount({ hens: 50, byHand: 0, eggs: 0 })
    const added = await lastLine()
    await act.edit(added.recordId, 52)
    const edited = await lastLine()
    await act.edit(added.recordId, 54)
    const again = await lastLine()
    const wait = says('This was changed again later. Undo the later change first.')
    expect(await act.undo(added.id)).toEqual(wait)
    expect(await act.undo(edited.id)).toEqual(wait)
    for (const line of [again, edited, added]) expect(await act.undo(line.id)).toMatchObject({ ok: true })
    expect(await only('count')).toMatchObject([{ deleted: true }])
  })

  it('never lets the total go below zero', async () => {
    await act.addHens(5)
    const five = await lastLine()
    await act.hensDied(60)
    expect(await act.undo(five.id)).toEqual(says('Your total would go below zero.'))
    expect(await act.undo('nothing')).toEqual(says('This change could not be found.'))
  })
})

describe('correcting the total', () => {
  it('upwards adds a start record with the difference', async () => {
    expect(await act.correctTotal(60)).toMatchObject({ ok: true })
    expect((await only('start')).map((r) => r.n).sort()).toEqual([2, 58])
    expect((await numbers()).total).toBe(60)
  })

  it('downwards takes it off the newest start record first', async () => {
    await act.correctTotal(70)
    expect(await act.correctTotal(65)).toMatchObject({ ok: true })
    expect((await only('start')).map((r) => r.n).sort()).toEqual([58, 7])
    await act.correctTotal(50)
    expect((await only('start')).map((r) => r.n).sort()).toEqual([0, 50])
    expect((await numbers()).total).toBe(50)
  })

  it('works for every number, also when the hens came as new hens', async () => {
    await open(10)
    await act.addHens(50)
    await act.addHens(20)
    await act.hensDied(15)
    expect(await act.correctTotal(3)).toMatchObject({ ok: true })
    expect((await numbers()).total).toBe(3)
    expect(await act.correctTotal(0)).toMatchObject({ ok: true })
    expect((await numbers()).total).toBe(0)
    expect(await act.correctTotal(58)).toMatchObject({ ok: true })
    expect((await numbers()).total).toBe(58)
    for (const r of await only('new')) expect(r.deleted || r.n > 0).toBe(true)
  })

  it('does nothing when it is right already, and refuses wrong numbers', async () => {
    expect(await act.correctTotal(58)).toMatchObject({ ok: true })
    expect(await db.outbox.count()).toBe(1)
    expect(await act.correctTotal(-1)).toEqual(says('Enter 0 or more.'))
    expect(await act.correctTotal(2.5)).toEqual(says('Enter a whole number.'))
  })
})

describe('when the phone refuses to save', () => {
  const full = () => new DOMException('full', 'QuotaExceededError')
  const words = 'The phone could not save this. Free some space, or leave private browsing.'

  it('says so in words, and nothing is half saved', async () => {
    vi.spyOn(db.outbox, 'bulkAdd').mockRejectedValue(full())
    await expect(act.addHens(2)).rejects.toThrow(words)
    expect(await act.correctTotal(70)).toEqual(says(words))
    expect((await numbers()).total).toBe(58)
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
