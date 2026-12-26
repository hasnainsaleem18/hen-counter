import { afterEach, describe, expect, it, vi } from 'vitest'
import { change, GROWS_FOR } from './changes.ts'
import { newShed, recordsOf } from './testing/shed.ts'

afterEach(() => vi.useRealTimers())

const counted = (id: string, n: number) => ({
  recordId: id,
  data: { kind: 'count' as const, n, byHand: 0, day: '2026-12-26', at: 1000 },
})

describe('writing a change', () => {
  it('puts it into the records and the outbox', async () => {
    const { db, shedId } = await newShed()
    await change(db, shedId, (shed) => shed.write([counted('a', 2)]))
    await change(db, shedId, (shed) => shed.write([counted('a', 3)]))
    await change(db, shedId, (shed) => shed.write([{ recordId: 'a', data: null }]))

    expect(await recordsOf(db, shedId)).toMatchObject([{ id: 'a', kind: 'count', n: 3, deleted: true, rev: 0 }])
    const waiting = await db.outbox.toArray()
    expect(waiting.map((w) => w.data?.n ?? null)).toEqual([2, 3, null])
  })

  it('saves nothing at all when one part of it fails', async () => {
    const { db, shedId } = await newShed()
    vi.spyOn(db.outbox, 'bulkAdd').mockRejectedValueOnce(new Error('full'))
    await expect(change(db, shedId, (shed) => shed.write([counted('a', 2)]))).rejects.toThrow('full')
    expect(await db.records.count()).toBe(0)
  })

  it('is refused for a shed that is gone', async () => {
    const { db, shedId } = await newShed()
    await db.sheds.update(shedId, { problem: 'gone' })
    for (const id of [shedId, 'other']) {
      await expect(change(db, id, async () => 1)).rejects.toThrow('This shed is not on this phone any more.')
    }
  })

  it('asks the phone to keep the records, once', async () => {
    const persist = vi.fn().mockResolvedValue(true)
    vi.stubGlobal('navigator', { ...navigator, storage: { persist } })
    vi.resetModules()
    const fresh = await import('./changes.ts')
    const { db, shedId } = await newShed()
    expect(persist).not.toHaveBeenCalled()
    await fresh.change(db, shedId, async () => 1)
    await fresh.change(db, shedId, async () => 1)
    expect(persist).toHaveBeenCalledTimes(1)
    vi.unstubAllGlobals()
  })
})

describe('the time of a new record', () => {
  it('is after everything saved so far, even if another phone has a fast clock', async () => {
    const { db, shedId } = await newShed()
    const ahead = Date.now() + 600_000
    await change(db, shedId, (shed) =>
      shed.write([{ ...counted('a', 1), data: { ...counted('a', 1).data, at: ahead } }]),
    )
    expect(await change(db, shedId, (shed) => shed.nextAt())).toBe(ahead + 1)
  })

  it('does not follow a clock that is more than a day wrong', async () => {
    const { db, shedId } = await newShed()
    const ahead = Date.now() + 40 * 3600_000
    await change(db, shedId, (shed) =>
      shed.write([{ ...counted('a', 1), data: { ...counted('a', 1).data, at: ahead } }]),
    )
    expect(await change(db, shedId, (shed) => shed.nextAt())).toBeLessThan(ahead)
  })
})

describe('adding to the last egg change', () => {
  const eggs = (n: number) => ({
    recordId: `eggs-${n}`,
    data: { kind: 'eggs' as const, n, byHand: 0, day: '2026-12-26', at: 1000 },
    growsUntil: Date.now() + GROWS_FOR,
  })
  const grow =
    (n: number, day = '2026-12-26') =>
    async (shed: { grow(day: string, n: number): Promise<boolean> }) =>
      shed.grow(day, n)

  it('works while the change is fresh and did not leave the phone', async () => {
    const { db, shedId } = await newShed()
    await change(db, shedId, (shed) => shed.write([eggs(1)]))
    expect(await change(db, shedId, grow(2))).toBe(true)
    expect(await db.outbox.toArray()).toMatchObject([{ data: { n: 3 } }])
    expect(await recordsOf(db, shedId)).toMatchObject([{ n: 3 }])
  })

  it('leaves nothing behind when plus and minus cancel out', async () => {
    const { db, shedId } = await newShed()
    await change(db, shedId, (shed) => shed.write([eggs(1)]))
    expect(await change(db, shedId, grow(-1))).toBe(true)
    for (const table of [db.records, db.outbox]) expect(await table.count()).toBe(0)
  })

  it('does not touch another day, a change that was sent, an old one, or one that is not the last', async () => {
    const { db, shedId } = await newShed()
    await change(db, shedId, (shed) => shed.write([eggs(1)]))
    expect(await change(db, shedId, grow(1, '2026-12-25'))).toBe(false)

    await db.outbox.toCollection().modify({ tried: true })
    expect(await change(db, shedId, grow(1))).toBe(false)

    await db.outbox.toCollection().modify({ tried: false, growsUntil: Date.now() - 1 })
    expect(await change(db, shedId, grow(1))).toBe(false)

    await db.outbox.toCollection().modify({ growsUntil: Date.now() + GROWS_FOR })
    await change(db, shedId, (shed) => shed.write([counted('a', 1)]))
    expect(await change(db, shedId, grow(1))).toBe(false)
  })
})
