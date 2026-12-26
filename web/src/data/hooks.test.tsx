import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react'
import { type ReactNode, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  bringBack,
  DataProvider,
  makeBackup,
  readBackup,
  useActions,
  useDay,
  useMonth,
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
/**
 * Closes the app and lets a sync that is still going on finish. Testing Library only does the first by itself when
 * Vitest has global functions, which it has not here. An app that stays open goes on reading the database and asking
 * the server during the next test, and after the last one, when there is no window any more.
 */
afterEach(async () => {
  vi.useRealTimers()
  cleanup()
  await phone.sync.run()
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
})

async function open(wrapper = inApp) {
  const app = renderHook(useEverything, { wrapper })
  await waitFor(() => expect(app.result.current.sheds.loading).toBe(false), slow)
  return app
}
type App = Awaited<ReturnType<typeof open>>

const count = (app: App, hens: number) => act(() => app.result.current.actions.saveCount({ hens, byHand: 0, eggs: 0 }))
const lastCount = (app: App) => app.result.current.today?.lastCount?.n

/** The app on this phone, signed in as Sara, with one shed in the account and a count of 58 hens in it. */
async function openAsSara(wrapper = inApp) {
  const app = await open(wrapper)
  await act(() => app.result.current.sheds.create('Home shed'))
  await count(app, 58)
  await act(() => app.result.current.session.signUp('Sara', 'sara@example.com', 'password'))
  await saved(app)
  return { app, shedId: app.result.current.sheds.current!.id }
}
const saved = (app: App) => waitFor(() => expect(app.result.current.sync.state).toBe('saved'), slow)

describe('without an account', () => {
  it('starts empty, then everything works on this phone only', async () => {
    const app = await open()
    const { result } = app
    expect(result.current.session).toMatchObject({ status: 'guest', user: null })
    expect(result.current.sheds).toMatchObject({ sheds: [], current: null })
    expect(result.current.today).toBeUndefined()

    await act(() => result.current.sheds.create('Home shed'))
    await waitFor(() => expect(result.current.today).toMatchObject({ lastCount: null, eggs: 0 }), slow)
    expect(result.current.sheds.current).toEqual({ id: expect.any(String), name: 'Home shed', shared: false })
    await act(() => result.current.actions.addEggs(3))
    await count(app, 56)
    await waitFor(() => expect(result.current.today).toMatchObject({ eggs: 3, lastCount: { n: 56 } }), slow)
    expect(result.current.sync).toMatchObject({ state: 'local', waiting: 0, lastSaved: null })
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

  it('refuses a shed without a name', async () => {
    const { result } = await open()
    await expect(result.current.sheds.create('  ')).rejects.toThrow('Enter a name for the shed.')
  })

  it('changes between sheds and renames them', async () => {
    const app = await open()
    const { result } = app
    let first = ''
    await act(async () => void (first = (await result.current.sheds.create('First')).id))
    await count(app, 10)
    await act(() => result.current.sheds.create('Second'))
    await count(app, 20)
    await waitFor(() => expect(lastCount(app)).toBe(20), slow)
    await act(() => result.current.sheds.choose(first))
    await waitFor(() => expect(lastCount(app)).toBe(10), slow)
    await act(async () => expect(await result.current.sheds.rename(first, ' Old barn ')).toMatchObject({ ok: true }))
    await waitFor(() => expect(result.current.sheds.current?.name).toBe('Old barn'), slow)
    expect(await result.current.sheds.rename(first, '')).toEqual({ ok: false, message: 'Enter a name for the shed.' })
  })
})

describe('with an account', () => {
  it('sends what is on the phone and shows that it is saved', async () => {
    const { app, shedId } = await openAsSara()
    expect(app.result.current.session).toMatchObject({ status: 'signed-in', user: { name: 'Sara' } })
    expect(app.result.current.sheds.current).toMatchObject({ shared: true })
    expect(app.result.current.sync).toMatchObject({ waiting: 0 })
    expect(app.result.current.sync.lastSaved).toBeGreaterThan(0)
    expect(server.sheds.get(shedId)!.records.size).toBe(1)

    await count(app, 2)
    await waitFor(() => expect(server.sheds.get(shedId)!.records.size).toBe(2), slow)
    await saved(app)
  })

  it('says that it is offline and how much waits, and opens signed in without internet', async () => {
    const { app } = await openAsSara()
    line.offline = true
    await count(app, 2)
    await waitFor(() => expect(app.result.current.sync).toMatchObject({ state: 'offline', waiting: 1 }), slow)
    app.unmount()

    const again = await open()
    expect(again.result.current.session).toMatchObject({ status: 'signed-in', user: { name: 'Sara' } })
    await waitFor(() => expect(lastCount(again)).toBe(2), slow)
    line.offline = false
    await act(() => again.result.current.sync.syncNow())
    await saved(again)
  })

  it('never says that all is saved while eggs wait, not even when a page has just opened', async () => {
    const seen: string[] = []
    const Page = () => {
      seen.push(useSync().state)
      return null
    }
    const Tab = () => {
      const [open, setOpen] = useState(false)
      return open ? <Page /> : <button onClick={() => setOpen(true)}>Shed</button>
    }
    const { app } = await openAsSara(({ children }) => (
      <DataProvider>
        {children}
        <Tab />
      </DataProvider>
    ))
    await act(() => app.result.current.actions.addEggs(2))
    await waitFor(() => expect(app.result.current.sync).toMatchObject({ state: 'saving', waiting: 1 }), slow)

    await act(async () => {
      screen.getByRole('button', { name: 'Shed' }).click()
      await breathe()
    })
    expect(new Set(seen)).toEqual(new Set(['saving']))
  })

  it('asks to sign in again after a real 401, and records still go on', async () => {
    const { app, shedId } = await openAsSara()
    line.account = null
    await count(app, 2)
    await waitFor(() => expect(app.result.current.session.status).toBe('expired'), slow)
    expect(app.result.current.sync).toMatchObject({ state: 'problem', waiting: 1 })
    await count(app, 3)
    await waitFor(() => expect(lastCount(app)).toBe(3), slow)
    await act(() => app.result.current.session.signIn('sara@example.com', 'password'))
    await saved(app)
    expect(server.sheds.get(shedId)!.records.size).toBe(3)
  })

  it('shows a refused change as a problem until syncNow', async () => {
    const { app } = await openAsSara()
    server.refuses = () => true
    await count(app, 2)
    await waitFor(() => expect(app.result.current.sync.state).toBe('problem'), slow)
    await waitFor(() => expect(lastCount(app)).toBe(58), slow)
    await act(() => app.result.current.sync.syncNow())
    await saved(app)
  })

  it('signs out only after a warning, and leaves nothing behind', async () => {
    const { app } = await openAsSara()
    line.offline = true
    await count(app, 2)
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
    await waitFor(() => expect(lastCount(app)).toBe(58), slow)
  })
})

describe('a shed that is not in the account any more', () => {
  it('is gone until the person was told, then it leaves the phone', async () => {
    const { app, shedId } = await openAsSara()
    server.sheds.delete(shedId)
    await count(app, 57)
    await waitFor(() => expect(app.result.current.sync.state).toBe('gone'), slow)
    line.offline = true
    act(() => void window.dispatchEvent(new Event('offline')))
    expect(app.result.current.sync.state).toBe('gone')
    expect(app.result.current.sheds.current).toMatchObject({ id: shedId })
    await waitFor(() => expect(lastCount(app)).toBe(57), slow)
    await act(() => app.result.current.sync.syncNow())
    await waitFor(() => expect(app.result.current.sheds.sheds).toEqual([]), slow)
    expect(app.result.current.sync.state).not.toBe('gone')
    expect(await phone.db.records.count()).toBe(0)
  })

  it('is only a problem while another shed is open', async () => {
    const { app, shedId } = await openAsSara()
    await act(() => app.result.current.sheds.create('Second'))
    await waitFor(() => expect(app.result.current.sheds.current?.shared).toBe(true), slow)
    server.sheds.delete(shedId)
    window.dispatchEvent(new Event('online'))
    await waitFor(() => expect(app.result.current.sync.state).toBe('problem'), slow)
    await act(() => app.result.current.sheds.choose(shedId))
    await waitFor(() => expect(app.result.current.sync.state).toBe('gone'), slow)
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
        <button onClick={() => void create('Shed')}>create {sheds.length}</button>
        <button onClick={() => void actions.addFor(day, 'eggs', 7)}>eggs</button>
        <output aria-label="day">{one ? `${one.day} ${one.hens} ${one.eggs}` : 'loading'}</output>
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
    await waitFor(() => expect(text('day')).toBe(`${day} null 7`), slow)
    await waitFor(() => expect(text('month')).toBe('7'), slow)
    app.rerender(<Screen shown={today} />)
    expect(text('day')).toBe('loading')
    await waitFor(() => expect(text('day')).toBe(`${today} null 0`), slow)
  })

  it('show the counts of the day, also after an edit and a delete', async () => {
    const { result } = renderHook(() => ({ all: useEverything(), day: useDay(today) }), { wrapper: inApp })
    await waitFor(() => expect(result.current.all.sheds.loading).toBe(false), slow)
    await act(() => result.current.all.sheds.create('Shed'))
    for (const hens of [10, 5]) await act(() => result.current.all.actions.saveCount({ hens, byHand: 0, eggs: 0 }))
    await waitFor(() => expect(result.current.day?.counts.map((r) => r.n)).toEqual([10, 5]), slow)
    const [first, second] = result.current.day!.counts
    await act(() => result.current.all.actions.edit(first!.id, 11))
    await act(() => result.current.all.actions.remove(second!.id))
    await waitFor(() => expect(result.current.day).toMatchObject({ hens: 11, counts: [{ n: 11 }] }), slow)
  })
})

describe('today turns over', () => {
  const evening = new Date(2031, 11, 30, 23, 59, 50).getTime()

  it('at midnight and when the app is shown again', async () => {
    const { result } = await open()
    await act(() => result.current.sheds.create('Shed'))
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
    const app = await open()
    const { result } = app
    let from = ''
    await act(async () => void (from = (await result.current.sheds.create('Shed')).id))
    await count(app, 15)
    const { name, blob } = await makeBackup(from)
    const read = await readBackup(new File([await blob.text()], name))
    if (!read.ok) throw new Error(read.message)
    let to = ''
    await act(async () => void (to = (await result.current.sheds.create(read.value.name ?? 'Shed')).id))
    await act(() => bringBack(to, read.value))
    await waitFor(() => expect(lastCount(app)).toBe(15), slow)
  })
})

describe('outside the app', () => {
  it('says what is missing', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    expect(() => renderHook(() => useSession())).toThrow('DataProvider')
  })
})
