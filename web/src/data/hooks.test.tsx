import { act, render, renderHook, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  acceptInvite,
  bringBack,
  DataProvider,
  lookUpInvite,
  makeBackup,
  readBackup,
  useActions,
  useDay,
  useMonth,
  usePeople,
  useSession,
  useSheds,
  useSync,
  useToday,
} from './index.ts'
import { addDays, dayOf } from './days.ts'
import { phone } from './phone.ts'
import { breathe } from './testing/breathe.ts'
import { FakeServer, type Line } from './testing/fake-server.ts'

vi.setConfig({ testTimeout: 30_000 })

let server: FakeServer
let line: Line

beforeEach(async () => {
  await phone.db.forgetEverything()
  server = new FakeServer()
  line = server.connect()
  vi.stubGlobal('fetch', line.fetch)
  document.cookie = 'XSRF-TOKEN=token'
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const inApp = ({ children }: { children: ReactNode }) => <DataProvider>{children}</DataProvider>
const slow = { timeout: 10_000 }

const useEverything = () => ({
  session: useSession(),
  sheds: useSheds(),
  today: useToday(),
  actions: useActions(),
  sync: useSync(),
  people: usePeople(),
})

async function open() {
  const app = renderHook(useEverything, { wrapper: inApp })
  await waitFor(() => expect(app.result.current.sheds.loading).toBe(false), slow)
  return app
}
type App = Awaited<ReturnType<typeof open>>

/** The app on this phone, signed in as Sara, with one shed in the account. */
async function openAsSara(hens = 58) {
  const app = await open()
  await act(() => app.result.current.sheds.create('Home shed', hens))
  await act(() => app.result.current.session.signUp('Sara', 'sara@example.com', 'password'))
  await saved(app)
  return { app, shedId: app.result.current.sheds.current!.id }
}
const saved = (app: App) => waitFor(() => expect(app.result.current.sync.state).toBe('saved'), slow)

describe('without an account', () => {
  it('starts empty, then everything works on this phone only', async () => {
    const { result } = await open()
    expect(result.current.session).toMatchObject({ status: 'guest', user: null })
    expect(result.current.sheds).toMatchObject({ sheds: [], current: null, canEdit: false })
    expect(result.current.today).toBeUndefined()

    await act(() => result.current.sheds.create('Home shed', 58))
    await waitFor(() => expect(result.current.today).toMatchObject({ total: 58, missing: 0, eggs: 0 }), slow)
    expect(result.current.sheds).toMatchObject({
      canEdit: true,
      current: { name: 'Home shed', role: 'owner', shared: false },
    })
    await act(() => result.current.actions.addEggs(3))
    await act(async () => expect(await result.current.actions.saveCount({ hens: 56, byHand: 0, eggs: 0 })).toBe(2))
    await waitFor(() => expect(result.current.today).toMatchObject({ missing: 2, eggs: 3, lastCount: { n: 56 } }), slow)
    expect(result.current.sync).toMatchObject({ state: 'local', waiting: 0, lastSaved: null })
    expect(result.current.people).toMatchObject({ loading: false, people: null })
    expect(line.calls.every((c) => c === 'GET /config')).toBe(true)
  })

  it('knows whether the password can be reset', async () => {
    const { result } = await open()
    await waitFor(() => expect(result.current.session.canResetPassword).toBe(true), slow)
    expect(await result.current.session.forgotPassword('sara@example.com')).toMatchObject({ ok: true })
    expect(await result.current.session.resetPassword('old', 'sara@example.com', 'password')).toEqual({
      ok: false,
      message: 'This link is too old.',
    })
  })

  it('refuses a shed without a name or with a wrong number', async () => {
    const { result } = await open()
    await expect(result.current.sheds.create('  ', 5)).rejects.toThrow('Enter a name for the shed.')
    await expect(result.current.sheds.create('Shed', -5)).rejects.toThrow('Enter 0 or more.')
  })

  it('changes between sheds and renames them', async () => {
    const { result } = await open()
    let first = ''
    await act(async () => void (first = (await result.current.sheds.create('First', 10)).id))
    await act(() => result.current.sheds.create('Second', 20))
    await waitFor(() => expect(result.current.today?.total).toBe(20), slow)
    await act(() => result.current.sheds.choose(first))
    await waitFor(() => expect(result.current.today?.total).toBe(10), slow)
    await act(async () => expect(await result.current.sheds.rename(first, ' Old barn ')).toMatchObject({ ok: true }))
    await waitFor(() => expect(result.current.sheds.current?.name).toBe('Old barn'), slow)
    expect(await result.current.sheds.rename(first, '')).toEqual({ ok: false, message: 'Enter a name for the shed.' })
  })
})

describe('with an account', () => {
  it('sends what is on the phone and shows that it is saved', async () => {
    const { app, shedId } = await openAsSara()
    expect(app.result.current.session).toMatchObject({ status: 'signed-in', user: { name: 'Sara' } })
    expect(app.result.current.sheds.current).toMatchObject({ shared: true, people: 1 })
    expect(app.result.current.sync).toMatchObject({ waiting: 0 })
    expect(app.result.current.sync.lastSaved).toBeGreaterThan(0)
    expect(server.sheds.get(shedId)!.records.size).toBe(1)

    await act(() => app.result.current.actions.addHens(2))
    await waitFor(() => expect(server.sheds.get(shedId)!.records.size).toBe(2), slow)
    await saved(app)
  })

  it('says that it is offline and how much waits, and opens signed in without internet', async () => {
    const { app } = await openAsSara()
    line.offline = true
    await act(() => app.result.current.actions.addHens(2))
    await waitFor(() => expect(app.result.current.sync).toMatchObject({ state: 'offline', waiting: 1 }), slow)
    app.unmount()

    const again = await open()
    expect(again.result.current.session).toMatchObject({ status: 'signed-in', user: { name: 'Sara' } })
    await waitFor(() => expect(again.result.current.today?.total).toBe(60), slow)
    line.offline = false
    await act(() => again.result.current.sync.syncNow())
    await saved(again)
  })

  it('asks to sign in again after a real 401, and records still go on', async () => {
    const { app, shedId } = await openAsSara()
    line.account = null
    await act(() => app.result.current.actions.addHens(2))
    await waitFor(() => expect(app.result.current.session.status).toBe('expired'), slow)
    expect(app.result.current.sync).toMatchObject({ state: 'problem', waiting: 1 })
    await act(() => app.result.current.actions.addHens(3))
    await waitFor(() => expect(app.result.current.today?.total).toBe(63), slow)
    await act(() => app.result.current.session.signIn('sara@example.com', 'password'))
    await saved(app)
    expect(server.sheds.get(shedId)!.records.size).toBe(3)
  })

  it('shows a refused change as a problem until syncNow', async () => {
    const { app, shedId } = await openAsSara()
    server.addPerson(shedId, server.accounts[0]!, 'viewer')
    await act(() => app.result.current.actions.addHens(2))
    await waitFor(() => expect(app.result.current.sync.state).toBe('problem'), slow)
    await waitFor(() => expect(app.result.current.today?.total).toBe(58), slow)
    await waitFor(() => expect(app.result.current.sheds.canEdit).toBe(false), slow)
    await act(() => app.result.current.sync.syncNow())
    await saved(app)
  })

  it('signs out only after a warning, and leaves nothing behind', async () => {
    const { app } = await openAsSara()
    line.offline = true
    await act(() => app.result.current.actions.addHens(2))
    await act(async () => expect(await app.result.current.session.signOut()).toMatchObject({ ok: false }))
    expect(app.result.current.session.status).toBe('signed-in')
    await act(async () => expect(await app.result.current.session.signOut(true)).toMatchObject({ ok: true }))
    await waitFor(() => expect(app.result.current.session.status).toBe('guest'), slow)
    expect(app.result.current.sheds.sheds).toEqual([])
  })

  it('shows no numbers before the first ones arrived', async () => {
    const { app } = await openAsSara()
    await act(() => app.result.current.session.signOut())
    line.trouble = (call) => (call.endsWith('/sync') ? 'lost' : null)
    await act(() => app.result.current.session.signIn('sara@example.com', 'password'))
    await waitFor(() => expect(app.result.current.sheds.current?.name).toBe('Home shed'), slow)
    expect(app.result.current.today).toBeUndefined()
    line.trouble = () => null
    await act(() => app.result.current.sync.syncNow())
    await waitFor(() => expect(app.result.current.today?.total).toBe(58), slow)
  })
})

describe('people', () => {
  it('are shown, changed and removed by the owner', async () => {
    const { app, shedId } = await openAsSara()
    const ali = server.addAccount('Ali')
    server.addPerson(shedId, ali, 'editor')
    app.unmount()
    const { result } = await open()
    await waitFor(
      () =>
        expect(result.current.people.people).toEqual([
          { id: server.accounts[0]!.id, name: 'Sara', role: 'owner', you: true },
          { id: ali.id, name: 'Ali', role: 'editor', you: false },
        ]),
      slow,
    )
    await waitFor(() => expect(result.current.sheds.current?.people).toBe(2), slow)
    await act(() => result.current.people.setRole(ali.id, 'viewer'))
    await waitFor(() => expect(result.current.people.people?.[1]?.role).toBe('viewer'), slow)
    await act(() => result.current.people.remove(ali.id))
    await waitFor(() => expect(result.current.people.people).toHaveLength(1), slow)
    await waitFor(() => expect(result.current.sheds.current?.people).toBe(1), slow)
  })

  it('are not shown without internet, and come when it is back', async () => {
    const { app } = await openAsSara()
    app.unmount()
    line.trouble = (call) => (call.endsWith('/people') ? 'lost' : null)
    const { result } = await open()
    await waitFor(() => expect(result.current.people).toMatchObject({ loading: false, people: null }), slow)
    line.trouble = () => null
    act(() => void window.dispatchEvent(new Event('online')))
    await waitFor(() => expect(result.current.people.people).toHaveLength(1), slow)
  })

  it('come in with a link that works once', async () => {
    const { app, shedId } = await openAsSara()
    const invited = await app.result.current.people.invite('editor')
    if (!invited.ok) throw new Error(invited.message)
    const token = invited.value.url.split('/').at(-1)!
    expect(invited.value.url).toBe(`${window.location.origin}/join/${token}`)
    expect(invited.value.expiresAt).toBeGreaterThan(Date.now())
    await act(() => app.result.current.session.signOut())

    expect(await lookUpInvite(token)).toEqual({ ok: true, value: { shed: 'Home shed', from: 'Sara', role: 'editor' } })
    expect(await acceptInvite(token)).toEqual({ ok: false, message: 'Sign in to go on.' })
    await act(() => app.result.current.session.signUp('Ali', 'ali@example.com', 'password'))
    await act(async () =>
      expect(await acceptInvite(token)).toMatchObject({ ok: true, value: { id: shedId, shared: true } }),
    )
    await waitFor(() => expect(app.result.current.today?.total).toBe(58), slow)
    const gone = { ok: false, message: 'This invite was used already or is too old. Ask for a new one.' }
    expect(await lookUpInvite(token)).toEqual(gone)
    expect(await lookUpInvite('nothing')).toEqual(gone)
  })

  it('can leave a shed, which then leaves the phone', async () => {
    const { app, shedId } = await openAsSara()
    const ali = server.addAccount('Ali')
    server.addPerson(shedId, ali, 'editor')
    await act(() => app.result.current.session.signOut())
    await act(() => app.result.current.session.signIn('ali@example.com', 'password'))
    await waitFor(() => expect(app.result.current.sheds.sheds).toHaveLength(1), slow)
    await act(async () => expect(await app.result.current.people.remove(ali.id)).toMatchObject({ ok: true }))
    await waitFor(() => expect(app.result.current.sheds.sheds).toHaveLength(0), slow)
    expect(await phone.db.records.count()).toBe(0)
  })

  it('notices that the session is over', async () => {
    const { app } = await openAsSara()
    line.account = null
    await act(async () => expect(await app.result.current.people.invite('viewer')).toMatchObject({ ok: false }))
    await waitFor(() => expect(app.result.current.session.status).toBe('expired'), slow)
  })
})

describe('days and months', () => {
  const today = dayOf(Date.now())
  const day = addDays(today, -40)
  const [year, month] = day.split('-').map(Number) as [number, number]

  function Screen({ shown }: { shown: string }) {
    const { sheds, create } = useSheds()
    const actions = useActions()
    const one = useDay(shown)
    const all = useMonth(year, month - 1)
    return (
      <>
        <button onClick={() => void create('Shed', 10)}>create {sheds.length}</button>
        <button onClick={() => void actions.addFor(day, 'eggs', 7)}>eggs</button>
        <output aria-label="day">{one ? `${one.day} ${one.eggs} ${one.changes.length}` : 'loading'}</output>
        <output aria-label="month">{all ? all.eggs : 'loading'}</output>
      </>
    )
  }
  const text = (label: string) => screen.getByLabelText(label).textContent

  it('follow every change and never show the numbers of another day', async () => {
    const app = render(<Screen shown={day} />, { wrapper: inApp })
    await act(async () => (await screen.findByText('create 0')).click())
    await screen.findByText('create 1', undefined, slow)
    await act(async () => screen.getByText('eggs').click())
    await waitFor(() => expect(text('day')).toBe(`${day} 7 0`), slow)
    await waitFor(() => expect(text('month')).toBe('7'), slow)
    app.rerender(<Screen shown={today} />)
    expect(text('day')).toBe('loading')
    await waitFor(() => expect(text('day')).toBe(`${today} 0 0`), slow)
  })

  it('show edits and deletes of the day', async () => {
    const { result } = renderHook(() => ({ all: useEverything(), day: useDay(today) }), { wrapper: inApp })
    await waitFor(() => expect(result.current.all.sheds.loading).toBe(false), slow)
    await act(() => result.current.all.sheds.create('Shed', 10))
    await act(() => result.current.all.actions.addHens(5))
    await waitFor(() => expect(result.current.day?.records).toHaveLength(2), slow)
    const added = result.current.day!.records.find((r) => r.kind === 'new')!
    await act(() => result.current.all.actions.edit(added.id, 6))
    await act(() => result.current.all.actions.remove(added.id))
    await waitFor(
      () => expect(result.current.day?.changes.map((l) => l.action).sort()).toEqual(['delete', 'edit']),
      slow,
    )
    expect(result.current.day).toMatchObject({ total: 10 })
  })
})

describe('today turns over', () => {
  const evening = new Date(2031, 11, 30, 23, 59, 50).getTime()

  it('at midnight and when the app is shown again', async () => {
    const { result } = await open()
    await act(() => result.current.sheds.create('Shed', 10))
    await waitFor(() => expect(result.current.today).toBeDefined(), slow)

    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: evening })
    document.dispatchEvent(new Event('visibilitychange'))
    const shows = async (day: string) => {
      for (let i = 0; i < 200 && result.current.today?.day !== day; i += 1) {
        await act(async () => {
          vi.advanceTimersByTime(0)
          await breathe()
        })
      }
      expect(result.current.today?.day).toBe(day)
    }
    await shows('2031-12-30')
    act(() => void vi.advanceTimersByTime(11_000))
    await shows('2031-12-31')
    vi.setSystemTime(new Date(2032, 0, 3, 8))
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    await shows('2032-01-03')
  })
})

describe('backups through the door of the data layer', () => {
  it('come back into a new shed', async () => {
    const { result } = await open()
    let from = ''
    await act(async () => void (from = (await result.current.sheds.create('Shed', 10)).id))
    await act(() => result.current.actions.addHens(5))
    const { name, blob } = await makeBackup(from)
    const read = await readBackup(new File([await blob.text()], name))
    if (!read.ok) throw new Error(read.message)
    let to = ''
    await act(async () => void (to = (await result.current.sheds.create(read.value.name ?? 'Shed', null)).id))
    await act(() => bringBack(to, read.value))
    await waitFor(() => expect(result.current.today?.total).toBe(15), slow)
  })
})

describe('outside the app', () => {
  it('says what is missing', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    expect(() => renderHook(() => useSession())).toThrow('DataProvider')
  })
})
