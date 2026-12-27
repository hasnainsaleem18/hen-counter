import { describe, expect, it, vi } from 'vitest'
import { bringBack, makeBackup, readBackup } from './backup.ts'
import { makeActions } from './actions.ts'
import { dayOf } from './days.ts'
import { eggsOn, lastCount } from './numbers.ts'
import { createShed } from './sheds.ts'
import { newShed, recordsOf } from './testing/shed.ts'
import type { Backup } from './types.ts'

const file = (content: unknown, name = 'hens.json') =>
  new File([typeof content === 'string' ? content : JSON.stringify(content)], name)
const alive = async (...at: Parameters<typeof recordsOf>) => (await recordsOf(...at)).filter((r) => !r.deleted)

async function read(content: unknown): Promise<Backup> {
  const answer = await readBackup(file(content))
  if (!answer.ok) throw new Error(answer.message)
  return answer.value
}
async function refused(content: unknown): Promise<string> {
  const answer = await readBackup(file(content))
  if (answer.ok) throw new Error('should have been refused')
  return answer.message
}

const ID = '0b4bb2de-6b8e-4a4d-9f5e-3f0f4f6f7a01'
const record = { id: ID, kind: 'count', n: 56, by_hand: 2, day: '2026-12-20', at: 1766217600000 }
const v2 = (...records: unknown[]) => ({ app: 'hen-counter', v: 2, shed: { name: 'Home shed' }, made: 0, records })

describe('a backup file', () => {
  it('holds the shed and its records as the contract says, without deleted ones', async () => {
    const { db, shedId } = await newShed()
    const act = makeActions(db, shedId, () => undefined)
    await act.saveCount({ hens: 57, byHand: 3, eggs: 6 })
    await act.saveCount({ hens: 2, byHand: 0, eggs: 0 })
    const wrong = (await recordsOf(db, shedId)).find((r) => r.n === 2)!
    await act.remove(wrong.id)

    const { name, blob } = await makeBackup(db, shedId)
    expect(name).toBe(`hens-${dayOf(Date.now())}.json`)
    const content = JSON.parse(await blob.text())
    expect(content).toMatchObject({ app: 'hen-counter', v: 2, shed: { name: 'Home shed' } })
    expect(content.records).toHaveLength(2)
    expect(Object.keys(content.records[0]).sort()).toEqual(['at', 'by_hand', 'day', 'id', 'kind', 'n'])
  })

  it('gives another shed the same numbers', async () => {
    const { db, shedId } = await newShed()
    await makeActions(db, shedId, () => undefined).saveCount({ hens: 55, byHand: 3, eggs: 9 })
    const { blob } = await makeBackup(db, shedId)
    const backup = await read(await blob.text())
    expect(backup.name).toBe('Home shed')

    // Also on the same phone, where the first shed still has records with the same ids.
    const copy = await createShed(db, 'Copy')
    await bringBack(db, copy.id, backup)
    for (const id of [shedId, copy.id]) {
      const records = await recordsOf(db, id)
      expect(lastCount(records)).toMatchObject({ n: 55, byHand: 3 })
      expect(eggsOn(records, dayOf(Date.now()))).toBe(9)
    }
  })
})

describe('reading a file', () => {
  const NOT_ONE = 'This is not a backup of the hen counter.'
  const BROKEN = 'This backup is damaged, so it cannot be used.'

  it('accepts a right one', async () => {
    expect(await read(v2(record))).toEqual({
      name: 'Home shed',
      records: [{ id: ID, kind: 'count', n: 56, byHand: 2, day: '2026-12-20', at: record.at }],
    })
  })

  it('says when it is something else', async () => {
    for (const other of [
      '',
      'hello',
      '[]',
      'null',
      '7',
      {},
      { v: 1 },
      { app: 'other', v: 2, records: [] },
      { v: 1, log: {}, eggs: {} },
    ]) {
      expect(await refused(other)).toBe(NOT_ONE)
    }
  })

  it('says when it was made by a newer app', async () => {
    expect(await refused({ ...v2(), v: 3 })).toBe(
      'This backup was made by a newer version of the app. Open the app again to update it.',
    )
  })

  it('says when something in it is wrong', async () => {
    const wrong: object[] = [
      { id: 'abc' },
      { id: 5 },
      { kind: 'cows' },
      { n: -1 },
      { n: 1.5 },
      { n: '56' },
      { n: 100_001 },
      { by_hand: 57 },
      { by_hand: -1 },
      { by_hand: undefined },
      { day: '2026-02-30' },
      { day: 5 },
      { at: -1 },
      { at: 'yesterday' },
      { at: 1.5 },
      { kind: 'ducks', by_hand: 0 },
      { kind: 'eggs', by_hand: 1 },
    ]
    for (const part of wrong) expect(await refused(v2({ ...record, ...part }))).toBe(BROKEN)
    expect(await refused(v2(record, record))).toBe(BROKEN)
    expect(await refused(v2(null))).toBe(BROKEN)
    expect(await refused({ ...v2(), records: 'none' })).toBe(NOT_ONE)
  })

  it('accepts negative numbers only where the contract does', async () => {
    const eggs = await read(v2({ ...record, kind: 'eggs', n: -3, by_hand: 0 }))
    expect(eggs.records[0]).toMatchObject({ kind: 'eggs', n: -3 })
  })

  it('does not accept days that have not come yet, because the server would not', async () => {
    const soon = 'This backup has a date that has not come yet. Check the date on this phone.'
    expect(await refused(v2({ ...record, at: Date.now() + 48 * 3600_000 }))).toBe(soon)
    expect(await refused(v2({ ...record, day: '2099-01-01' }))).toBe(soon)
  })

  it('does not open a file that is far too big', async () => {
    const big = file(v2(record))
    vi.spyOn(big, 'size', 'get').mockReturnValue(50 * 1024 * 1024)
    const text = vi.spyOn(big, 'text')
    expect(await readBackup(big)).toEqual({ ok: false, message: 'This file is too big to be a backup.' })
    expect(text).not.toHaveBeenCalled()
    const many = Array.from({ length: 50_001 }, () => 0)
    expect(await refused(v2(...many))).toBe('This file is too big to be a backup.')
  })

  it('works without a name', async () => {
    expect(await read({ ...v2(record), shed: undefined })).toMatchObject({ name: null })
    expect(await read({ ...v2(record), shed: { name: 5 } })).toMatchObject({ name: null })
  })
})

describe('bringing a backup back', () => {
  it('replaces what the shed holds, through changes that can be sent', async () => {
    const { db, shedId } = await newShed()
    await makeActions(db, shedId, () => undefined).saveCount({ hens: 50, byHand: 0, eggs: 4 })
    await db.outbox.clear()
    await bringBack(db, shedId, await read(v2(record)))
    expect(await alive(db, shedId)).toMatchObject([{ id: ID, kind: 'count', n: 56, byHand: 2 }])
    const sent = await db.outbox.toArray()
    expect(sent.map((w) => w.data?.n ?? 'delete').sort()).toEqual([56, 'delete', 'delete'])
  })

  it('twice changes nothing more', async () => {
    const { db, shedId } = await newShed()
    const backup = await read(v2(record))
    await bringBack(db, shedId, backup)
    await bringBack(db, shedId, backup)
    expect(await db.outbox.count()).toBe(1)
    expect(await recordsOf(db, shedId)).toMatchObject([{ n: 56 }])
  })

  it('brings back records that were deleted or edited since', async () => {
    const { db, shedId } = await newShed()
    const second = { ...record, id: ID.replace('01', '02'), kind: 'eggs', n: 5, by_hand: 0 }
    const backup = await read(v2(record, second))
    await bringBack(db, shedId, backup)
    const act = makeActions(db, shedId, () => undefined)
    await act.edit(ID, 30)
    await act.remove(second.id)
    await bringBack(db, shedId, backup)
    expect((await alive(db, shedId)).map((r) => [r.kind, r.n])).toEqual([
      ['count', 56],
      ['eggs', 5],
    ])
  })

  it('does all of it or nothing', async () => {
    const { db, shedId } = await newShed()
    await makeActions(db, shedId, () => undefined).saveCount({ hens: 58, byHand: 0, eggs: 0 })
    vi.spyOn(db.outbox, 'bulkAdd').mockRejectedValue(new DOMException('full', 'QuotaExceededError'))
    await expect(bringBack(db, shedId, await read(v2(record)))).rejects.toThrow('The phone could not save this.')
    expect(await alive(db, shedId)).toMatchObject([{ kind: 'count', n: 58 }])
  })

  it('refuses a file in which a record of this shed is something else', async () => {
    const { db, shedId } = await newShed()
    await bringBack(db, shedId, await read(v2(record)))
    await expect(bringBack(db, shedId, await read(v2({ ...record, kind: 'eggs', by_hand: 0 })))).rejects.toThrow(
      'This backup is damaged, so it cannot be used.',
    )
  })
})
