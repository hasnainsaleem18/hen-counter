import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { signIn, signOut, signUp } from './account.ts'
import { makeActions } from './actions.ts'
import { ApiError, createApi } from './api.ts'
import { change, GROWS_FOR } from './changes.ts'
import type { HenDb } from './db.ts'
import { eggsOn, total } from './numbers.ts'
import { countWaiting, createShed, renameShed, takeShedList } from './sheds.ts'
import { createSync, type Sync } from './sync.ts'
import { breathe } from './testing/breathe.ts'
import { FakeServer, type Line } from './testing/fake-server.ts'
import { newDb, recordsOf } from './testing/shed.ts'
import type { Actions } from './types.ts'

// Some of these send hundreds of changes, which takes a while on a busy computer.
vi.setConfig({ testTimeout: 30_000 })

let server: FakeServer

interface Phone {
  db: HenDb
  line: Line
  sync: Sync
  api: ReturnType<typeof createApi>
  act(shedId: string): Actions
}

function phone(db = newDb(), line = server.connect(), locks?: LockManager): Phone {
  const api = createApi(line)
  const sync = createSync({ db, api, locks })
  return { db, line, api, sync, act: (shedId) => makeActions(db, shedId, () => undefined) }
}

/** Sara's phone with an account and one shed that the server has. */
async function saras(hens = 58) {
  const sara = phone()
  const shed = await createShed(sara.db, 'Home shed', hens)
  await signUp(sara, 'Sara', 'sara@example.com', 'password')
  await sara.sync.run()
  return { sara, shedId: shed.id, act: sara.act(shed.id) }
}

/** Another person with a phone who can open the shed. */
async function joins(name: string, shedId: string, role: 'editor' | 'viewer' = 'editor') {
  const other = phone()
  const account = server.addAccount(name)
  server.addPerson(shedId, account, role)
  await signIn(other, account.email, 'password')
  await other.sync.run()
  return { other, account, act: other.act(shedId) }
}

const waiting = (p: Phone) => countWaiting(p.db)
const onServer = (shedId: string) => [...server.sheds.get(shedId)!.records.values()]
const syncCalls = (line: Line) => line.calls.filter((c) => c.endsWith('/sync')).length
const eggs = async (p: Phone, shedId: string) => {
  const records = await recordsOf(p.db, shedId)
  return records.filter((r) => r.kind === 'eggs' && !r.deleted).reduce((n, r) => n + r.n, 0)
}

beforeEach(() => {
  server = new FakeServer()
})
afterEach(() => vi.useRealTimers())

describe('sending and getting', () => {
  it('sends nothing without an account', async () => {
    const guest = phone()
    await createShed(guest.db, 'Home shed', 58)
    await guest.sync.run()
    expect(guest.line.calls).toEqual([])
    expect(await waiting(guest)).toBe(2)
  })

  it('sends the shed and everything in it once there is an account', async () => {
    const { sara, shedId, act } = await saras()
    await act.hensDied(2)
    await sara.sync.run()
    expect(server.sheds.get(shedId)).toMatchObject({ name: 'Home shed' })
    expect(onServer(shedId).map((r) => [r.kind, r.n])).toEqual([
      ['start', 58],
      ['died', 2],
    ])
    expect(await countWaiting(sara.db)).toBe(0)
    expect(await sara.db.sheds.get(shedId)).toMatchObject({ shared: true, cursor: 2, ready: true, problem: null })
    expect(await recordsOf(sara.db, shedId)).toMatchObject([{ byName: 'Sara' }, { byName: 'Sara' }])
    expect((await sara.db.log.toArray()).map((l) => l.rev).sort()).toEqual([1, 2])
    expect((await sara.db.state()).lastSaved).toBeGreaterThan(0)
  })

  it('brings the changes of one phone to the other', async () => {
    const { sara, shedId, act } = await saras()
    const { other, act: ali } = await joins('Ali', shedId)
    await ali.addEggs(5)
    await act.addEggs(3)
    for (const p of [other, sara, other]) await p.sync.run({ evenGrowing: true })
    expect(await eggs(sara, shedId)).toBe(8)
    expect(await eggs(other, shedId)).toBe(8)
  })

  it('sends many changes in parts and gets many in parts', async () => {
    const { sara, shedId } = await saras()
    const many = Array.from({ length: 450 }, (_, i) => ({
      recordId: `eggs-${i}`,
      data: { kind: 'eggs' as const, n: 1, byHand: 0, day: '2026-12-26', at: 1000 + i },
    }))
    await change(sara.db, shedId, (shed) => shed.write(many))
    const before = syncCalls(sara.line)
    await sara.sync.run()
    expect(syncCalls(sara.line) - before).toBe(3)
    expect(onServer(shedId)).toHaveLength(451)

    server.page = 100
    const { other } = await joins('Ali', shedId)
    // Five pages, and one more look because `joins` asks again while signing in still gets them.
    expect(syncCalls(other.line)).toBe(6)
    expect(await eggs(other, shedId)).toBe(450)
    expect(await other.db.sheds.get(shedId)).toMatchObject({ cursor: 451, ready: true })
  })

  it('keeps an applied change on screen while its record is still on a later page', async () => {
    const { sara, shedId, act } = await saras()
    const { act: ali, other } = await joins('Ali', shedId)
    for (let i = 1; i <= 5; i += 1) await ali.addHens(i)
    await other.sync.run()
    await act.correctTotal(50)
    server.page = 2
    const seen: number[] = []
    sara.line.trouble = (call) => (call.endsWith('/sync') && seen.push(1) > 1 ? 'lost' : null)
    await sara.sync.run()
    const start = (await recordsOf(sara.db, shedId)).find((r) => r.kind === 'start')
    expect(start!.n).toBe(50)
    sara.line.trouble = () => null
    await sara.sync.run()
    expect(total(await recordsOf(sara.db, shedId))).toBe(65)
  })
})

describe('a change that still waits', () => {
  it('stays on top of what the server says about the same record', async () => {
    const { sara, shedId, act } = await saras()
    const { other, act: ali } = await joins('Ali', shedId)
    const [start] = await recordsOf(sara.db, shedId)
    await ali.edit(start!.id, 70)
    await other.sync.run()

    // Sara's own change is made while the answer with Ali's change is on its way.
    let once = true
    sara.line.meanwhile = async (call) => {
      if (!call.endsWith('/sync') || !once) return
      once = false
      await act.edit(start!.id, 65)
      sara.line.trouble = () => 'lost'
    }
    await sara.sync.run()
    expect(await recordsOf(sara.db, shedId)).toMatchObject([{ n: 65 }])
    expect(await sara.db.known.toArray()).toMatchObject([{ n: 70, byName: 'Ali' }])

    sara.line.trouble = () => null
    for (const p of [sara, other]) await p.sync.run()
    expect(await recordsOf(other.db, shedId)).toMatchObject([{ n: 65, byName: 'Sara' }])
  })

  it('is not lost and not doubled when the answer gets lost', async () => {
    const { sara, shedId, act } = await saras()
    await act.addEggs(4)
    sara.line.trouble = (call) => (call.endsWith('/sync') ? 'answer lost' : null)
    await sara.sync.run({ evenGrowing: true })
    expect(await waiting(sara)).toBe(1)
    expect(sara.sync.trouble()).toBe('offline')

    // More eggs now are a new change, because the server may already have the first one.
    await act.addEggs(1)
    expect(await waiting(sara)).toBe(2)
    sara.line.trouble = () => null
    await sara.sync.run({ evenGrowing: true })
    expect(
      onServer(shedId)
        .filter((r) => r.kind === 'eggs')
        .map((r) => r.n),
    ).toEqual([4, 1])
    expect(await eggs(sara, shedId)).toBe(5)
    expect(sara.sync.trouble()).toBeNull()
  })

  it('does not leave while more eggs may still be tapped', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const { sara, shedId, act } = await saras()
    await act.addHens(2)
    await act.addEggs(1)
    await sara.sync.run()
    await act.addEggs(1)
    expect(onServer(shedId).map((r) => r.kind)).toEqual(['start', 'new'])
    vi.setSystemTime(Date.now() + GROWS_FOR + 1)
    await sara.sync.run()
    expect(onServer(shedId).at(-1)).toMatchObject({ kind: 'eggs', n: 2 })
  })
})

describe('a refused change', () => {
  it('is taken back, also when it was an edit, and syncNow clears the problem', async () => {
    const { sara, shedId } = await saras()
    const { other, account, act: ali } = await joins('Ali', shedId)
    const [start] = await recordsOf(other.db, shedId)
    await ali.edit(start!.id, 70)
    await ali.addHens(3)
    server.addPerson(shedId, account, 'viewer')
    await other.sync.run()

    expect(await recordsOf(other.db, shedId)).toMatchObject([{ n: 58, byName: 'Sara' }])
    expect(await other.db.log.count()).toBe(1)
    expect(await waiting(other)).toBe(0)
    expect(await other.db.sheds.get(shedId)).toMatchObject({ problem: 'refused', role: 'viewer' })
    expect(await recordsOf(sara.db, shedId)).toHaveLength(1)

    await other.sync.run()
    expect(await other.db.sheds.get(shedId)).toMatchObject({ problem: 'refused' })
    await other.sync.syncNow()
    expect(await other.db.sheds.get(shedId)).toMatchObject({ problem: null })
  })

  it('does not stop the good ones around it', async () => {
    const { sara, shedId, act } = await saras()
    await act.addHens(1)
    await sara.db.outbox.toCollection().modify((w) => void (w.data!.n = 0))
    await act.addHens(2)
    await sara.sync.run()
    expect(onServer(shedId).map((r) => r.n)).toEqual([58, 2])
    expect(total(await recordsOf(sara.db, shedId))).toBe(60)
  })
})

describe('when the server does not work', () => {
  it('keeps everything and says what is wrong', async () => {
    const { sara, act } = await saras()
    await act.addHens(1)
    sara.line.trouble = () => 'broken'
    await sara.sync.run()
    expect(sara.sync.trouble()).toBe('server')
    sara.line.offline = true
    await sara.sync.run()
    expect(sara.sync.trouble()).toBe('offline')
    expect(await waiting(sara)).toBe(1)
  })

  it('does not go round in circles when the server settles nothing', async () => {
    const { sara, act } = await saras()
    await act.addHens(1)
    const empty = { applied: [], refused: [], records: [], log: [], cursor: 1, more: true }
    vi.spyOn(sara.api, 'sync').mockResolvedValue(empty)
    await sara.sync.run()
    expect(sara.api.sync).toHaveBeenCalledTimes(1)
    expect(sara.sync.trouble()).toBe('server')
  })

  it('goes on with the other sheds when one of them does not work', async () => {
    const { sara, shedId } = await saras()
    const second = await createShed(sara.db, 'Another shed', 10)
    sara.line.trouble = (call) => (call.includes(`${second.id}/sync`) ? 'broken' : null)
    await sara.act(shedId).addHens(4)
    await sara.sync.run()
    expect(onServer(shedId)).toHaveLength(2)
    expect(sara.sync.trouble()).toBe('server')
  })
})

describe('when the session is over', () => {
  it('keeps everything until the person signs in again', async () => {
    const { sara, shedId, act } = await saras()
    sara.line.account = null
    await act.addHens(1)
    await sara.sync.run()
    expect(await sara.db.state()).toMatchObject({ expired: true, user: { name: 'Sara' } })
    const calls = sara.line.calls.length
    await act.addHens(2)
    await sara.sync.run()
    expect(sara.line.calls).toHaveLength(calls)

    await signIn(sara, 'sara@example.com', 'password')
    await sara.sync.run()
    expect(onServer(shedId).map((r) => r.n)).toEqual([58, 1, 2])
  })
})

describe('when the person cannot open the shed any more', () => {
  it('keeps the shed until they were told, then takes it off the phone', async () => {
    const { shedId } = await saras()
    const { other, account } = await joins('Ali', shedId)
    server.sheds.get(shedId)!.roles.delete(account.id)
    await other.sync.run()
    expect(await other.db.sheds.get(shedId)).toMatchObject({ problem: 'removed' })
    expect(other.sync.trouble()).toBeNull()
    await expect(other.act(shedId).addHens(1)).rejects.toThrow('This shed is not on this phone any more.')
    await other.sync.syncNow()
    for (const table of other.db.tables.filter((t) => t.name !== 'phone')) expect(await table.count()).toBe(0)
  })

  it('comes back when they are let in again before that', async () => {
    const { shedId } = await saras()
    const { other, account } = await joins('Ali', shedId)
    server.sheds.get(shedId)!.roles.delete(account.id)
    await other.sync.run()
    server.addPerson(shedId, account, 'editor')
    other.sync.lookAgain()
    await other.sync.run()
    expect(await other.db.sheds.get(shedId)).toMatchObject({ problem: null })
  })

  it('does not believe a 404 while the account still has the shed', async () => {
    const { sara, shedId, act } = await saras()
    await act.addHens(1)
    vi.spyOn(sara.api, 'sync').mockRejectedValue(new ApiError('not-found'))
    await sara.sync.run()
    expect(await sara.db.sheds.get(shedId)).toMatchObject({ problem: null })
    expect(sara.sync.trouble()).toBe('server')
    expect(await waiting(sara)).toBe(1)
  })
})

describe('sheds', () => {
  it('get their new name and people from the account', async () => {
    const { sara, shedId } = await saras()
    const { other } = await joins('Ali', shedId)
    await renameShed(other.db, shedId, 'Big shed')
    expect(await waiting(other)).toBe(1)
    await other.sync.run()
    expect(await waiting(other)).toBe(0)
    sara.sync.lookAgain()
    await sara.sync.run()
    expect(await sara.db.sheds.get(shedId)).toMatchObject({ name: 'Big shed', people: 2, role: 'owner' })
  })

  it('keep a name that was changed again while the first one was being sent', async () => {
    const { sara, shedId } = await saras()
    await renameShed(sara.db, shedId, 'First')
    sara.line.meanwhile = async (call) => {
      if (call.startsWith('PATCH') && call.endsWith(shedId)) {
        sara.line.meanwhile = () => undefined
        await renameShed(sara.db, shedId, 'Second')
      }
    }
    await sara.sync.run()
    expect(await sara.db.sheds.get(shedId)).toMatchObject({ name: 'Second', renamed: true })
    await sara.sync.run()
    expect(server.sheds.get(shedId)!.name).toBe('Second')
  })

  it('go back to the old name when the new one is refused', async () => {
    const { shedId } = await saras()
    const { other, account } = await joins('Ali', shedId)
    await renameShed(other.db, shedId, 'Mine now')
    server.addPerson(shedId, account, 'viewer')
    await other.sync.run()
    expect(await other.db.sheds.get(shedId)).toMatchObject({ name: 'Home shed', renamed: false, problem: 'refused' })
  })

  it('that were joined while an older list was on its way stay', async () => {
    const { shedId } = await saras()
    const { other, account } = await joins('Ali', shedId)
    server.sheds.get(shedId)!.roles.delete(account.id)
    await other.db.forget(shedId)
    other.line.meanwhile = async (call) => {
      if (call !== 'GET /me') return
      other.line.meanwhile = () => undefined
      server.addPerson(shedId, account, 'editor')
      const joined = { id: shedId, name: 'Home shed', role: 'editor' as const, people: 2 }
      await takeShedList(other.db, account.id, [joined], [])
    }
    other.sync.lookAgain()
    await other.sync.run()
    expect(await other.db.sheds.get(shedId)).toMatchObject({ problem: null, ready: true })
  })

  it('made without internet are sent later, also with the answer lost in between', async () => {
    const { sara } = await saras()
    sara.line.offline = true
    const second = await createShed(sara.db, 'Second', 0)
    await sara.sync.run()
    expect(await sara.db.sheds.get(second.id)).toMatchObject({ shared: false })
    sara.line.offline = false
    sara.line.trouble = (call) => (call === 'POST /sheds' ? 'answer lost' : null)
    await sara.sync.run()
    sara.line.trouble = () => null
    await sara.sync.run()
    expect(await sara.db.sheds.get(second.id)).toMatchObject({ shared: true })
    expect(onServer(second.id)).toHaveLength(1)
  })
})

describe('an answer that comes too late', () => {
  it('leaves no hole when the person signed out and in again meanwhile', async () => {
    const { sara, shedId, act } = await saras()
    await act.addHens(1)
    await sara.sync.run()
    let release: () => void = () => undefined
    sara.line.meanwhile = (call) => (call.endsWith('/sync') ? new Promise((done) => (release = done)) : undefined)
    const before = syncCalls(sara.line)
    const running = sara.sync.run()
    while (syncCalls(sara.line) === before) await breathe()
    sara.line.meanwhile = () => undefined
    await signOut(sara, false)
    await signIn(sara, 'sara@example.com', 'password')
    release()
    await running
    await sara.sync.run()
    expect(total(await recordsOf(sara.db, shedId))).toBe(59)
  })
})

describe('when the server was brought back from an older copy', () => {
  it('gets back what it lost from the phone, once', async () => {
    const { sara, shedId, act } = await saras()
    const { other, act: ali } = await joins('Ali', shedId)
    const [start] = await recordsOf(sara.db, shedId)
    await act.addHens(5)
    await act.edit(start!.id, 60)
    await sara.sync.run()
    await ali.hensDied(2)
    for (const p of [other, sara]) await p.sync.run()

    server.goBackTo(shedId, 1)
    await act.addHens(1)
    for (let i = 0; i < 2; i += 1) await sara.sync.run()
    expect(server.sheds.get(shedId)!.log).toHaveLength(5)
    expect(
      onServer(shedId)
        .map((r) => [r.kind, r.n])
        .sort(),
    ).toEqual([
      ['died', 2],
      ['new', 1],
      ['new', 5],
      ['start', 60],
    ])
    expect(total(await recordsOf(sara.db, shedId))).toBe(64)
    expect(await waiting(sara)).toBe(0)
  })

  it('leaves the records of somebody who may only look as they are', async () => {
    const { sara, shedId, act } = await saras()
    await act.addHens(5)
    await sara.sync.run()
    const { other } = await joins('Ali', shedId, 'viewer')
    server.goBackTo(shedId, 1)
    await other.sync.run()
    expect(total(await recordsOf(other.db, shedId))).toBe(63)
    expect(await other.db.sheds.get(shedId)).toMatchObject({ problem: null })
    await sara.sync.run()
    await other.sync.run()
    expect(total(await recordsOf(other.db, shedId))).toBe(63)
  })
})

describe('one at a time', () => {
  it('joins calls that come while it runs and then looks once more', async () => {
    const { sara, act } = await saras()
    const before = syncCalls(sara.line)
    let running = 0
    let most = 0
    const real = sara.api.sync
    vi.spyOn(sara.api, 'sync').mockImplementation(async (...a) => {
      running += 1
      most = Math.max(most, running)
      const answer = await real(...a)
      running -= 1
      return answer
    })
    await act.addHens(1)
    await Promise.all([sara.sync.run(), sara.sync.run(), sara.sync.run()])
    expect(most).toBe(1)
    expect(syncCalls(sara.line) - before).toBe(2)
    expect(await waiting(sara)).toBe(0)
  })

  it('waits for the other tab', async () => {
    const queue: (() => Promise<unknown>)[] = []
    let busy = false
    const request = async (_: string, __: LockOptions, work: () => Promise<unknown>) => {
      const turn = async () => {
        busy = true
        await work()
        busy = false
        await queue.shift()?.()
      }
      if (!busy) return turn()
      return new Promise<void>((done) => queue.push(() => turn().then(done)))
    }
    const locks = { request } as unknown as LockManager
    const { sara, shedId, act } = await saras()
    const first = phone(sara.db, sara.line, locks)
    const second = phone(sara.db, sara.line, locks)
    await act.addHens(1)
    const sent = vi.spyOn(first.api, 'sync')
    const sentToo = vi.spyOn(second.api, 'sync')
    await Promise.all([first.sync.run(), second.sync.run()])
    const changes = [...sent.mock.calls, ...sentToo.mock.calls].flatMap((c) => c[2])
    expect(changes).toHaveLength(1)
    expect(onServer(shedId)).toHaveLength(2)
  })

  it('goes on alone when the other tab never finishes', async () => {
    const stuck = {
      request: () => Promise.reject(new DOMException('waited too long', 'TimeoutError')),
    } as unknown as LockManager
    const { sara, act } = await saras()
    await act.addHens(1)
    await phone(sara.db, sara.line, stuck).sync.run()
    expect(await waiting(sara)).toBe(0)
  })

  it('two tabs without locks still count everything once', async () => {
    const { sara, shedId, act } = await saras()
    const tab = phone(sara.db, sara.line)
    await act.addHens(1)
    await act.addHens(2)
    await Promise.all([sara.sync.run(), tab.sync.run()])
    expect(onServer(shedId)).toHaveLength(3)
    expect(total(await recordsOf(sara.db, shedId))).toBe(61)
    expect(await waiting(sara)).toBe(0)
  })
})

describe('by itself', () => {
  let stop: () => void = () => undefined
  /** Lets this much time pass for the timers and gives the database room to work. */
  const pass = async (ms: number) => {
    vi.advanceTimersByTime(ms)
    await breathe(30)
  }
  const setHidden = (hidden: boolean) => {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden)
    document.dispatchEvent(new Event('visibilitychange'))
  }

  async function started() {
    const all = await saras()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: Date.now() })
    stop = all.sara.sync.start()
    await breathe(30)
    return { ...all, calls: () => syncCalls(all.sara.line) }
  }
  afterEach(() => stop())

  it('runs when opened, every minute, and stops when closed', async () => {
    const { calls } = await started()
    const opened = calls()
    expect(opened).toBeGreaterThan(1)
    await pass(59_000)
    expect(calls()).toBe(opened)
    await pass(2_000)
    expect(calls()).toBe(opened + 1)
    stop()
    await pass(600_000)
    expect(calls()).toBe(opened + 1)
  })

  it('waits longer and longer after failures, and tries at once when the internet is back', async () => {
    const { sara, calls } = await started()
    const tries: number[] = []
    sara.line.trouble = () => {
      tries.push(Date.now())
      return 'lost'
    }
    await pass(60_000)
    for (let i = 0; i < 200; i += 1) await pass(1000)
    const waits = tries.slice(1).map((t, i) => Math.round((t - tries[i]!) / 1000))
    expect(waits.slice(0, 7)).toEqual([2, 4, 8, 16, 32, 60, 60])

    sara.line.trouble = () => null
    const before = calls()
    window.dispatchEvent(new Event('online'))
    await breathe(30)
    expect(calls()).toBe(before + 1)
    expect(sara.sync.trouble()).toBeNull()
  })

  it('knows at once when the internet is gone', async () => {
    const { sara } = await started()
    const told = vi.fn()
    sara.sync.subscribe(told)
    window.dispatchEvent(new Event('offline'))
    expect(sara.sync.trouble()).toBe('offline')
    expect(told).toHaveBeenCalled()
  })

  it('rests while hidden and looks at the account again when shown', async () => {
    const { sara, calls } = await started()
    setHidden(true)
    const before = calls()
    await pass(600_000)
    expect(calls()).toBe(before)
    const looked = sara.line.calls.filter((c) => c === 'GET /me').length
    setHidden(false)
    await breathe(30)
    expect(calls()).toBe(before + 1)
    expect(sara.line.calls.filter((c) => c === 'GET /me')).toHaveLength(looked + 1)
  })

  it('sends a write at once, eggs after the last tap, and eggs at once when the app is closed', async () => {
    const { sara, shedId, calls } = await started()
    const act = makeActions(sara.db, shedId, sara.sync.wrote)
    await act.addHens(1)
    await breathe(30)
    expect(onServer(shedId)).toHaveLength(2)

    const before = calls()
    for (let i = 0; i < 3; i += 1) {
      await act.addEggs(1)
      await pass(GROWS_FOR - 1000)
    }
    expect(calls()).toBe(before)
    await pass(2000)
    expect(calls()).toBe(before + 1)
    expect(onServer(shedId).at(-1)).toMatchObject({ kind: 'eggs', n: 3 })

    await act.addEggs(1)
    setHidden(true)
    await breathe(30)
    expect(eggsOn(await recordsOf(sara.db, shedId), onServer(shedId).at(-1)!.day)).toBe(4)
    expect(onServer(shedId).at(-1)).toMatchObject({ kind: 'eggs', n: 1 })
  })
})
