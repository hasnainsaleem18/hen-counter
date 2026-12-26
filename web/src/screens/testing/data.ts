/** Stands in for '@/data' in the tests of the screens. All names and numbers are made up. */
import { act } from '@testing-library/react'
import { useSyncExternalStore, type ReactNode } from 'react'
import { vi } from 'vitest'
import type {
  Actions,
  Backup,
  Day,
  HenRecord,
  InviteInfo,
  LogLine,
  Month,
  Outcome,
  PeopleApi,
  Person,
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
export const homeShed: Shed = { id: 's1', name: 'Home shed', role: 'owner', people: 3, shared: true }
export const people: Person[] = [
  { id: 'u1', name: 'Bilal', role: 'owner', you: true },
  { id: 'u2', name: 'Sara', role: 'editor', you: false },
  { id: 'u3', name: 'Hamza', role: 'viewer', you: false },
]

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
  by: 'u1',
  byName: 'Bilal',
  deleted: false,
  rev: 1,
  ...more,
})

export const line = (more: Partial<LogLine>): LogLine => {
  const snapshot = { kind: 'eggs', byHand: 0, day: '2026-12-25', at: at('2026-12-25', '08:05') } as const
  return {
    id: 'c1',
    shedId: 's1',
    recordId: 'r2',
    action: 'edit',
    before: { ...snapshot, n: 36 },
    after: { ...snapshot, n: 38 },
    undoes: null,
    by: 'u2',
    byName: 'Sara',
    at: at('2026-12-25', '09:40'),
    rev: 2,
    ...more,
  }
}

const emptyMonth = (year: number, month0: number): Month => ({
  days: Array.from({ length: new Date(year, month0 + 1, 0).getDate() }, (_, i) => ({
    day: `${year}-${String(month0 + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`,
    eggs: 0,
    any: false,
    missing: false,
  })),
  eggs: 0,
  average: 0,
  most: null,
})

const thisMonth: Month = {
  days: emptyMonth(2026, 11).days.map((day, i) => ({
    ...day,
    eggs: december[i] ?? 0,
    any: i < december.length,
    missing: i === 11,
  })),
  eggs: december.reduce((a, b) => a + b, 0),
  average: 40,
  most: { day: '2026-12-18', eggs: 44 },
}

const emptyDay = (day: string): Day => ({ day, total: 58, eggs: 0, eggsBy: null, records: [], changes: [] })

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
    canEdit: true,
    choose: vi.fn(async () => {}),
    create: vi.fn(async (name: string) => ({ ...homeShed, id: 's2', name })),
    rename: works(),
  }
  const today: Today | undefined = {
    day: TODAY,
    total: 58,
    missing: 0,
    lastCount: { n: 58, at: at(TODAY, '07:10'), byHand: 0 },
    eggs: 41,
    eggsYesterday: 38,
    week: december.slice(-7).map((eggs, i) => ({ day: `2026-12-${20 + i}`, eggs })),
  }
  const days: Record<string, Day> = {
    [TODAY]: {
      ...emptyDay(TODAY),
      eggs: 41,
      eggsBy: { name: 'Sara', at: at(TODAY, '08:20') },
      records: [record({ id: 'r3', day: TODAY, at: at(TODAY, '07:10') })],
    },
    '2026-12-25': {
      ...emptyDay('2026-12-25'),
      eggs: 38,
      eggsBy: { name: 'Sara', at: at('2026-12-25', '08:05') },
      records: [record({ byHand: 1 })],
      changes: [line({})],
    },
  }
  const actions: Actions = {
    addEggs: vi.fn(async () => {}),
    setEggs: vi.fn(async () => {}),
    addHens: vi.fn(async () => {}),
    hensDied: vi.fn(async () => {}),
    foundHens: vi.fn(async () => {}),
    saveCount: vi.fn(async () => 0),
    addFor: works(),
    edit: works(),
    remove: works(),
    undo: works(),
    correctTotal: works(),
  }
  const sync: SyncApi = {
    state: 'saved',
    waiting: 0,
    lastSaved: Date.now() - 2 * 60_000 - 1000,
    syncNow: vi.fn(async () => {}),
  }
  const peopleApi: PeopleApi = {
    loading: false,
    people,
    invite: vi.fn(async (role: 'editor' | 'viewer') => ({
      ok: true as const,
      value: { url: `https://hens.example.com/join/${role}-token`, expiresAt: 0 },
    })),
    setRole: works(),
    remove: works(),
  }
  return {
    session,
    sheds,
    today: today as Today | undefined,
    months: { '2026-11': thisMonth } as Record<string, Month>,
    days,
    actions,
    sync,
    people: peopleApi,
    lookUpInvite: vi.fn(async (_token: string): Promise<Outcome<InviteInfo>> => ({
      ok: true,
      value: { shed: 'Home shed', from: 'Sara', role: 'editor' },
    })),
    acceptInvite: vi.fn(async (_token: string): Promise<Outcome<Shed>> => ({ ok: true, value: homeShed })),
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
export const usePeople = () => useData().people
export const lookUpInvite = (token: string) => data.lookUpInvite(token)
export const acceptInvite = (token: string) => data.acceptInvite(token)
export const makeBackup = (shedId: string) => data.makeBackup(shedId)
export const readBackup = (file: File) => data.readBackup(file)
export const bringBack = (shedId: string, backup: Backup) => data.bringBack(shedId, backup)
