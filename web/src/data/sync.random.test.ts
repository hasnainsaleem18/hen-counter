import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { signIn, signUp } from './account.ts'
import { makeActions } from './actions.ts'
import { createApi } from './api.ts'
import { addDays, dayOf } from './days.ts'
import { eggsOn } from './numbers.ts'
import { countWaiting, createShed } from './sheds.ts'
import { createSync } from './sync.ts'
import { FakeServer, type Trouble } from './testing/fake-server.ts'
import { newDb, recordsOf } from './testing/shed.ts'

vi.setConfig({ testTimeout: 30_000 })
beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 26, 9) }))
afterEach(() => vi.useRealTimers())

/** The same numbers for the same seed, so a failure can be run again. */
function dice(seed: number) {
  let state = seed
  const roll = (): number => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const below = (n: number) => Math.floor(roll() * n)
  const pick = <T>(list: readonly T[]): T => list[below(list.length)]!
  return { below, pick }
}

async function twoPhones(server: FakeServer) {
  const phones = [0, 1].map(() => {
    const db = newDb()
    const line = server.connect()
    const api = createApi(line)
    return { db, line, api, sync: createSync({ db, api }) }
  })
  const [a, b] = phones as [(typeof phones)[number], (typeof phones)[number]]
  const shed = await createShed(a.db, 'Home shed')
  await makeActions(a.db, shed.id, () => undefined).saveCount({ hens: 58, byHand: 0, eggs: 0 })
  await signUp(a, 'Sara', 'sara@example.com', 'password')
  await a.sync.run()
  await signIn(b, 'sara@example.com', 'password')
  await b.sync.run()
  return { shedId: shed.id, phones: phones.map((p) => ({ ...p, act: makeActions(p.db, shed.id, () => undefined) })) }
}

const TROUBLES: Trouble[] = [null, null, null, 'lost', 'answer lost', 'twice', 'broken']

const byId = <T extends { id: string }>(list: T[]): T[] => [...list].sort((x, y) => (x.id < y.id ? -1 : 1))

async function heal(phones: Awaited<ReturnType<typeof twoPhones>>['phones']): Promise<void> {
  for (const p of phones) p.line.trouble = () => null
  for (const p of [...phones, ...phones]) await p.sync.run({ evenGrowing: true })
}

it.each(Array.from({ length: 12 }, (_, i) => i + 1))(
  'two phones and a bad connection end with the records of the server (seed %i)',
  async (seed) => {
    const { below, pick } = dice(seed)
    const server = new FakeServer()
    const { shedId, phones } = await twoPhones(server)
    server.page = 1 + below(6)
    for (const p of phones) p.line.trouble = () => pick(TROUBLES)

    const running: Promise<void>[] = []
    for (let step = 0; step < 60; step += 1) {
      const p = pick(phones)
      vi.setSystemTime(Date.now() + below(6000))
      const today = dayOf(Date.now())
      const record = pick(await recordsOf(p.db, shedId))
      switch (below(8)) {
        case 0:
        case 1:
          await p.act.addEggs(pick([1, 1, 2, -1]))
          break
        case 2:
          await p.act.setEggs(pick([today, addDays(today, -1)]), below(20))
          break
        case 3:
          await p.act.saveCount({ hens: 50 + below(12), byHand: below(3), eggs: below(9) })
          break
        case 4:
          await p.act.edit(record.id, 1 + below(60))
          break
        case 5:
          await p.act.remove(record.id)
          break
        case 6:
          running.push(p.sync.run({ evenGrowing: below(2) === 1 }))
          break
        case 7:
          await p.sync.run()
      }
    }
    await Promise.all(running)
    await heal(phones)

    const theirs = server.sheds.get(shedId)!
    for (const p of phones) {
      expect(await countWaiting(p.db)).toBe(0)
      const mine = await recordsOf(p.db, shedId)
      expect(byId(mine)).toEqual(
        byId([...theirs.records.values()]).map(({ by_hand: byHand, ...r }) => ({ ...r, byHand, shedId })),
      )
      expect(byId(await p.db.known.toArray())).toEqual(byId(mine))
      expect(await p.db.sheds.get(shedId)).toMatchObject({ cursor: theirs.rev, problem: null })
    }
  },
)

it.each([101, 102, 103, 104])('every egg is counted once, whatever happens to the calls (seed %i)', async (seed) => {
  const { below, pick } = dice(seed)
  const server = new FakeServer()
  const { shedId, phones } = await twoPhones(server)
  for (const p of phones) p.line.trouble = () => pick(TROUBLES)
  const today = dayOf(Date.now())
  const running: Promise<void>[] = []
  const taps = 80
  for (let i = 0; i < taps; i += 1) {
    vi.setSystemTime(Date.now() + below(3000))
    const p = pick(phones)
    if (below(3) === 0) running.push(p.sync.run({ evenGrowing: below(2) === 1 }))
    await p.act.addEggs(1)
  }
  await Promise.all(running)
  await heal(phones)
  for (const p of phones) expect(eggsOn(await recordsOf(p.db, shedId), today)).toBe(taps)
  const laid = [...server.sheds.get(shedId)!.records.values()].filter((r) => r.kind === 'eggs')
  expect(laid.reduce((n, r) => n + r.n, 0)).toBe(taps)
  expect(laid.length).toBeLessThan(taps)
})

it.each(Array.from({ length: 12 }, (_, i) => 201 + i))(
  'nothing that a phone still has is lost, however often the server is brought back (seed %i)',
  async (seed) => {
    const { below, pick } = dice(seed)
    const server = new FakeServer()
    const { shedId, phones } = await twoPhones(server)
    server.page = 1 + below(6)
    for (const p of phones) p.line.trouble = () => pick(TROUBLES)
    const made = new Set<string>()
    const removed = new Set<string>()

    const running: Promise<void>[] = []
    for (let step = 0; step < 60; step += 1) {
      const p = pick(phones)
      vi.setSystemTime(Date.now() + below(6000))
      const record = pick((await recordsOf(p.db, shedId)).filter((r) => !r.deleted))
      switch (below(6)) {
        case 0:
        case 1:
          await p.act.saveCount({ hens: 50 + below(12), byHand: 0, eggs: 0 })
          break
        case 2:
          if (record) await p.act.edit(record.id, 1 + below(60))
          break
        case 3:
          if (record && removed.add(record.id)) await p.act.remove(record.id)
          break
        case 4:
          running.push(p.sync.run())
          break
        case 5:
          await p.sync.run()
      }
      for (const r of await recordsOf(p.db, shedId)) made.add(r.id)
      if (below(12) === 0) server.goBackTo(shedId, below(server.sheds.get(shedId)!.rev + 1), { marked: true })
    }
    await Promise.all(running)
    await heal(phones)
    await heal(phones)

    const theirs = server.sheds.get(shedId)!
    expect([...made].filter((id) => !removed.has(id) && !theirs.records.has(id))).toEqual([])
    for (const p of phones) {
      expect(await countWaiting(p.db)).toBe(0)
      const mine = await recordsOf(p.db, shedId)
      expect(byId(mine)).toEqual(
        byId([...theirs.records.values()]).map(({ by_hand: byHand, ...r }) => ({ ...r, byHand, shedId })),
      )
      expect(await p.db.sheds.get(shedId)).toMatchObject({ cursor: theirs.rev, restores: theirs.restores })
    }
  },
)
