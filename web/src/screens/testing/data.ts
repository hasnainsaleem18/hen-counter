/** Stands in for '@/data' in the tests of the screens. All names and numbers are made up. */
import { act } from '@testing-library/react'
import { useSyncExternalStore, type ReactNode } from 'react'
import { vi } from 'vitest'
import type {
  Actions,
  Backup,
  Day,
  HenRecord,
  Month,
  Outcome,
  SessionApi,
  Shed,
  ShedsApi,
  SyncApi,
  Today,
} from '@/data/types'

const at = (day: string, time: string) => new Date(`${day}T${time}`).getTime()
const done = { ok: true, value: undefined } as const
const works = () => vi.fn(async () => done)

export const TODAY = '2026-12-26'
export const you = { id: 'u1', name: 'Bilal', email: 'bilal@example.com' }
export const homeShed: Shed = { id: 's1', name: 'Home shed', shared: true }

const december = [
  39, 41, 37, 40, 38, 42, 41, 36, 39, 40, 43, 37, 38, 41, 40, 39, 42, 44, 41, 38, 40, 42, 39, 41, 38, 41,
]

export const record = (more: Partial<HenRecord>): HenRecord => ({
  id: 'r1',
  shedId: 's1',
  kind: 'count',
  n: 58,
  byHand: 0,
  day: '2026-12-25',
  at: at('2026-12-25', '07:12'),
  deleted: false,
  rev: 1,
  ...more,
})

const emptyMonth = (year: number, month0: number): Month => ({
  days: Array.from({ length: new Date(year, month0 + 1, 0).getDate() }, (_, i) => ({
    day: `${year}-${String(month0 + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`,
    hens: null,
    eggs: null,
  })),
  eggs: 0,
  average: 0,
})

const thisMonth: Month = {
  days: emptyMonth(2026, 11).days.map((day, i) => ({
    ...day,
    // The hens are counted on two days: today and yesterday.
    hens: i === 24 || i === 25 ? 58 : null,
    eggs: december[i] ?? null,
  })),
  eggs: december.reduce((a, b) => a + b, 0),
  average: 40,
}

const emptyDay = (day: string): Day => ({ day, hens: null, eggs: 0, eggsAt: null, counts: [] })

function example() {
  const session: SessionApi = {
    status: 'signed-in',
    user: you,
    canResetPassword: false,
    signIn: works(),
    signUp: works(),
    signOut: works(),
    forgotPassword: works(),
    resetPassword: works(),
  }
  const sheds: ShedsApi = {
    loading: false,
    sheds: [homeShed],
    current: homeShed,
    choose: vi.fn(async () => {}),
    create: vi.fn(async (name: string) => ({ ...homeShed, id: 's2', name })),
    rename: works(),
  }
  const today: Today | undefined = {
    day: TODAY,
    lastCount: { n: 58, at: at(TODAY, '07:10'), byHand: 0 },
    eggs: 41,
    eggsYesterday: 38,
  }
  const days: Record<string, Day> = {
    [TODAY]: {
      ...emptyDay(TODAY),
      hens: 58,
      eggs: 41,
      eggsAt: at(TODAY, '08:20'),
      counts: [record({ id: 'r3', day: TODAY, at: at(TODAY, '07:10') })],
    },
    '2026-12-25': {
      ...emptyDay('2026-12-25'),
      hens: 58,
      eggs: 38,
      eggsAt: at('2026-12-25', '08:05'),
      counts: [record({ byHand: 1 })],
    },
  }
  const actions: Actions = {
    addEggs: vi.fn(async () => {}),
    setEggs: vi.fn(async () => {}),
    saveCount: vi.fn(async () => {}),
    addFor: works(),
    edit: works(),
    remove: works(),
  }
  const sync: SyncApi = {
    state: 'saved',
    waiting: 0,
    lastSaved: Date.now() - 2 * 60_000 - 1000,
    syncNow: vi.fn(async () => {}),
  }
  return {
    session,
    sheds,
    today: today as Today | undefined,
    months: { '2026-11': thisMonth } as Record<string, Month>,
    days,
    actions,
    sync,
    makeBackup: vi.fn(async (_shedId: string) => ({ name: 'hens-2026-12-26.json', blob: new Blob(['{}']) })),
    readBackup: vi.fn(async (_file: File): Promise<Outcome<Backup>> => ({
      ok: true,
      value: { name: null, records: [] },
    })),
    bringBack: vi.fn(async (_shedId: string, _backup: Backup) => {}),
  }
}

/** What the screens see. A test changes it before it opens a page. */
export let data = example()

let version = 0
const watchers = new Set<() => void>()

export function resetData() {
  data = example()
}

/** New data arrives while a page is open. In the app that is always a moment after the call that caused it. */
export async function arrive(change: () => void) {
  await act(async () => {
    change()
    version++
    watchers.forEach((tell) => tell())
  })
}

function useData() {
  useSyncExternalStore(
    (tell) => {
      watchers.add(tell)
      return () => watchers.delete(tell)
    },
    () => version,
  )
  return data
}

export const DataProvider = ({ children }: { children: ReactNode }) => children
export const useSession = () => useData().session
export const useSheds = () => useData().sheds
export const useToday = () => useData().today
export const useMonth = (year: number, month0: number) =>
  useData().months[`${year}-${month0}`] ?? emptyMonth(year, month0)
export const useDay = (day: string) => useData().days[day] ?? emptyDay(day)
export const useActions = () => useData().actions
export const useSync = () => useData().sync
export const makeBackup = (shedId: string) => data.makeBackup(shedId)
export const readBackup = (file: File) => data.readBackup(file)
export const bringBack = (shedId: string, backup: Backup) => data.bringBack(shedId, backup)
