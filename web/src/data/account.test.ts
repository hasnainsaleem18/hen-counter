import { beforeEach, describe, expect, it } from 'vitest'
import { signIn, signOut, signUp } from './account.ts'
import { makeActions } from './actions.ts'
import { createApi } from './api.ts'
import { lastCount } from './numbers.ts'
import { allSheds, countWaiting, createShed } from './sheds.ts'
import { createSync } from './sync.ts'
import { breathe } from './testing/breathe.ts'
import { FakeServer } from './testing/fake-server.ts'
import { newDb, recordsOf } from './testing/shed.ts'

let server: FakeServer
beforeEach(() => {
  server = new FakeServer()
})

function phone(db = newDb()) {
  const line = server.connect()
  const api = createApi(line)
  return { db, line, api, sync: createSync({ db, api }) }
}
type Phone = ReturnType<typeof phone>

const names = async (p: Phone) => (await allSheds(p.db)).map((s) => s.name)
const ok = { ok: true, value: undefined }

const count = (p: Phone, shedId: string, hens: number) =>
  makeActions(p.db, shedId, () => undefined).saveCount({ hens, byHand: 0, eggs: 0 })

/** Sara has an account with one shed, made on another phone. */
async function sarasAccount() {
  const old = phone()
  const shed = await createShed(old.db, 'Home shed')
  await count(old, shed.id, 58)
  await signUp(old, 'Sara', 'sara@example.com', 'password')
  await old.sync.run()
  return shed.id
}
const signInAsSara = (p: Phone) => signIn(p, 'sara@example.com', 'password')

describe('signing up', () => {
  it('sends the shed of this phone', async () => {
    const p = phone()
    const shed = await createShed(p.db, 'Home shed')
    await count(p, shed.id, 58)
    expect(await signUp(p, 'Sara', 'sara@example.com', 'password')).toEqual(ok)
    await p.sync.run()
    expect(server.sheds.get(shed.id)!.records.size).toBe(1)
  })

  it('says what is wrong, field by field, and changes nothing', async () => {
    await sarasAccount()
    const p = phone()
    expect(await signUp(p, 'Sara', 'sara@example.com', 'password')).toEqual({
      ok: false,
      message: 'This email already has an account.',
      fields: { email: 'This email already has an account.' },
    })
    p.line.offline = true
    expect(await signUp(p, 'Ali', 'ali@example.com', 'password')).toMatchObject({
      message: 'No internet. Try again when you are connected.',
    })
    expect((await p.db.state()).user).toBeNull()
  })
})

describe('signing in on a phone', () => {
  it('without a shed brings the sheds of the account', async () => {
    await sarasAccount()
    const p = phone()
    expect(await signInAsSara(p)).toEqual(ok)
    expect(await allSheds(p.db)).toMatchObject([{ name: 'Home shed', shared: true, ready: false }])
    await p.sync.run()
    expect(await allSheds(p.db)).toMatchObject([{ ready: true }])
  })

  it('with a used shed keeps it and sends it as another one', async () => {
    const home = await sarasAccount()
    const p = phone()
    const local = await createShed(p.db, 'Phone shed')
    await makeActions(p.db, local.id, () => undefined).addEggs(3)
    await signInAsSara(p)
    await p.sync.run()
    expect(await names(p)).toEqual(['Home shed', 'Phone shed'])
    expect([...server.sheds.keys()]).toEqual([home, local.id])
    expect((await p.db.state()).shedId).toBe(local.id)
  })

  it('with a shed that holds nothing drops it when the account has one', async () => {
    await sarasAccount()
    const p = phone()
    await createShed(p.db, 'Empty shed')
    await signInAsSara(p)
    await p.sync.run()
    expect(await names(p)).toEqual(['Home shed'])
    expect(server.sheds.size).toBe(2)
  })

  it('with a shed that holds nothing sends it when the account has none', async () => {
    server.addAccount('Sara')
    const p = phone()
    await createShed(p.db, 'First shed')
    await signInAsSara(p)
    await p.sync.run()
    expect([...server.sheds.values()].map((s) => s.name)).toEqual(['First shed'])
  })

  it('does not double a shed that the account already has', async () => {
    const p = phone()
    const shed = await createShed(p.db, 'Home shed')
    await count(p, shed.id, 58)
    p.line.trouble = (call) => (call.endsWith('/sync') || call === 'POST /sheds' ? 'answer lost' : null)
    await signUp(p, 'Sara', 'sara@example.com', 'password')
    await p.sync.run()
    p.line.trouble = () => null
    expect(await countWaiting(p.db)).toBe(1)
    expect(server.sheds.get(shed.id)!.records.size).toBe(1)
    p.line.account = null
    await signInAsSara(p)
    await p.sync.run()
    expect(server.sheds.size).toBe(1)
    expect(await recordsOf(p.db, shed.id)).toHaveLength(1)
    expect(lastCount(await recordsOf(p.db, shed.id))?.n).toBe(58)
  })

  it('does nothing when the password is wrong or the account cannot be read', async () => {
    await sarasAccount()
    const p = phone()
    expect(await signIn(p, 'sara@example.com', 'wrong')).toMatchObject({ message: 'Email or password is wrong.' })
    p.line.trouble = (call) => (call === 'GET /me' ? 'lost' : null)
    expect(await signInAsSara(p)).toMatchObject({ ok: false })
    expect((await p.db.state()).user).toBeNull()
  })

  it('a second shed made while signed in is always sent', async () => {
    await sarasAccount()
    const p = phone()
    await signInAsSara(p)
    await createShed(p.db, 'Second shed')
    p.sync.lookAgain()
    await p.sync.run()
    expect(server.sheds.size).toBe(2)
  })
})

describe('when the session is over and somebody else signs in', () => {
  it('is refused while changes wait, and otherwise the phone changes hands', async () => {
    const shedId = await sarasAccount()
    server.addAccount('Ali')
    const p = phone()
    await signInAsSara(p)
    await p.sync.run()
    await count(p, shedId, 1)
    p.line.account = null
    await p.sync.run()

    expect(await signIn(p, 'ali@example.com', 'password')).toEqual({
      ok: false,
      message: 'Sara has 1 change on this phone that was not sent yet. Sign in as Sara first, or sign out.',
    })
    expect(await signIn(p, ' SARA@example.com ', 'wrong')).toMatchObject({ message: 'Email or password is wrong.' })
    await signInAsSara(p)
    await p.sync.run()
    expect(await signIn(p, 'ali@example.com', 'password')).toEqual(ok)
    expect(await names(p)).toEqual([])
    expect((await p.db.state()).user).toMatchObject({ name: 'Ali' })
  })
})

describe('a session that belongs to somebody else', () => {
  it('gets nothing of this account: the person has to sign in again', async () => {
    const shedId = await sarasAccount()
    const ali = server.addAccount('Ali')
    const p = phone()
    await signInAsSara(p)
    await p.sync.run()
    await count(p, shedId, 1)
    p.line.account = ali
    p.sync.lookAgain()
    await p.sync.run()
    expect(server.sheds.get(shedId)!.records.size).toBe(1)
    expect(await p.db.state()).toMatchObject({ user: { name: 'Sara' }, expired: true })
  })
})

describe('a late "signed out" for the person before', () => {
  it('does not make the next person sign in again', async () => {
    await sarasAccount()
    server.addAccount('Ali')
    const p = phone()
    await signInAsSara(p)
    await p.sync.run()
    p.line.account = null
    let release: () => void = () => undefined
    p.line.meanwhile = () => new Promise((done) => (release = done))
    const before = p.line.calls.length
    const running = p.sync.run()
    while (p.line.calls.length === before) await breathe()
    p.line.meanwhile = () => undefined
    expect(await signIn(p, 'ali@example.com', 'password')).toEqual(ok)
    release()
    await running
    expect(await p.db.state()).toMatchObject({ user: { name: 'Ali' }, expired: false })
  })
})

describe('signing out', () => {
  it('does nothing to a phone without an account', async () => {
    const p = phone()
    const shed = await createShed(p.db, 'Home shed')
    await count(p, shed.id, 58)
    expect(await signOut(p, true)).toEqual(ok)
    expect(await recordsOf(p.db, shed.id)).toHaveLength(1)
    expect(p.line.calls).toEqual([])
  })

  it('takes everything off the phone and ends the session', async () => {
    const shedId = await sarasAccount()
    const p = phone()
    await signInAsSara(p)
    await count(p, shedId, 1)
    expect(await signOut(p, false)).toEqual(ok)
    expect(server.sheds.get(shedId)!.records.size).toBe(2)
    expect(p.line.account).toBeNull()
    expect(await p.db.state()).toMatchObject({ user: null, expired: false, leaving: false, shedId: null })
    for (const table of p.db.tables.filter((t) => t.name !== 'phone')) expect(await table.count()).toBe(0)
  })

  it('warns when something was not sent, unless forced', async () => {
    const shedId = await sarasAccount()
    const p = phone()
    await signInAsSara(p)
    await p.sync.run()
    p.line.offline = true
    await count(p, shedId, 1)
    await count(p, shedId, 2)
    expect(await signOut(p, false)).toEqual({
      ok: false,
      message: '2 changes were not sent yet. If you sign out now, they are lost.',
    })
    expect(await recordsOf(p.db, shedId)).toHaveLength(3)
    expect(await signOut(p, true)).toEqual(ok)
    expect(await p.db.records.count()).toBe(0)
  })

  it('without internet tells the server later', async () => {
    await sarasAccount()
    const p = phone()
    await signInAsSara(p)
    p.line.offline = true
    await signOut(p, false)
    expect(await p.db.state()).toMatchObject({ user: null, leaving: true })
    p.line.offline = false
    await p.sync.run()
    expect(p.line.account).toBeNull()
    expect(await p.db.state()).toMatchObject({ leaving: false })
  })

  it('is not undone by an answer that was still on its way', async () => {
    const shedId = await sarasAccount()
    const p = phone()
    await signInAsSara(p)
    let release: () => void = () => undefined
    p.line.meanwhile = (call) => (call.endsWith('/sync') ? new Promise((done) => (release = done)) : undefined)
    const running = p.sync.run()
    while (!p.line.calls.some((c) => c.endsWith('/sync'))) await breathe()
    p.line.meanwhile = () => undefined
    expect(await signOut(p, false)).toEqual(ok)
    release()
    await running
    expect(await p.db.records.count()).toBe(0)
    expect(await p.db.sheds.count()).toBe(0)
    expect(await p.db.state()).toMatchObject({ user: null, expired: false })
    expect(shedId).toBeTruthy()
  })
})
