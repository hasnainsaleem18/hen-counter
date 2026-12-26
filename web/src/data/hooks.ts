import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useSyncExternalStore } from 'react'
import { makeActions } from './actions.ts'
import { dayOf, msToMidnight } from './days.ts'
import { orReadable, outcome } from './errors.ts'
import { dayView, monthView, todayView } from './numbers.ts'
import { phone } from './phone.ts'
import { usePhone } from './session.tsx'
import { countWaiting, createShed, plain, renameShed } from './sheds.ts'
import type { Trouble } from './sync.ts'
import type { Actions, Day, HenRecord, Month, ShedsApi, SyncApi, Today } from './types.ts'

const { db, sync } = phone

const shedCalls: Pick<ShedsApi, 'choose' | 'create' | 'rename'> = {
  choose: (id) => orReadable(() => db.remember({ shedId: id })),
  create: (name) =>
    orReadable(async () => {
      const shed = await createShed(db, name)
      sync.wrote(0)
      return shed
    }),
  rename: (id, name) =>
    outcome(async () => {
      await renameShed(db, id, name)
      sync.wrote(0)
    }),
}

export function useSheds(): ShedsApi {
  const { state, sheds, current } = usePhone()
  return useMemo(
    () => ({
      ...shedCalls,
      loading: state === undefined,
      sheds: sheds.map(plain),
      current: current && plain(current),
    }),
    [state, sheds, current],
  )
}

/**
 * Something worked out from the current shed, again after every change of it. undefined while loading, also while the
 * first records of a shed are still on their way. key: what else it depends on.
 */
function useFromShed<T>(key: string, read: (shedId: string) => Promise<T>): T | undefined {
  const { current } = usePhone()
  const shedId = current?.ready ? current.id : null
  const wanted = `${shedId} ${key}`
  const last = useLiveQuery(
    () => orReadable(async () => (shedId === null ? undefined : { wanted, value: await read(shedId) })),
    [wanted],
  )
  // The live query keeps its last answer until the next one is there, but that is about another day or shed.
  return last?.wanted === wanted ? last.value : undefined
}

const recordsOf = (shedId: string): Promise<HenRecord[]> => db.records.where('shedId').equals(shedId).toArray()

/** Calls back when it may be another day: at midnight, and when the app is shown after the phone slept. */
function onNewDay(changed: () => void): () => void {
  let timer: ReturnType<typeof setTimeout>
  const wait = () => {
    clearTimeout(timer)
    timer = setTimeout(look, msToMidnight(Date.now()))
  }
  const look = () => {
    changed()
    wait()
  }
  wait()
  document.addEventListener('visibilitychange', look)
  return () => {
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', look)
  }
}

export function useToday(): Today | undefined {
  const day = useSyncExternalStore(onNewDay, () => dayOf(Date.now()))
  return useFromShed(day, async (shedId) => todayView(await recordsOf(shedId), day))
}

export function useMonth(year: number, month0: number): Month | undefined {
  return useFromShed(`${year} ${month0}`, async (shedId) => monthView(await recordsOf(shedId), year, month0))
}

export function useDay(day: string): Day | undefined {
  return useFromShed(day, async (shedId) => dayView(await db.records.where({ shedId, day }).toArray(), day))
}

export function useActions(): Actions {
  const shedId = usePhone().current?.id ?? ''
  return useMemo(() => makeActions(db, shedId, sync.wrote), [shedId])
}

function syncState(
  { state, sheds, current }: ReturnType<typeof usePhone>,
  trouble: Trouble,
  waiting: number,
): SyncApi['state'] {
  if (current?.problem === 'gone') return 'gone'
  if (state?.expired) return 'problem'
  if (trouble === 'server' || sheds.some((s) => s.problem !== null)) return 'problem'
  if (trouble === 'offline') return 'offline'
  return waiting > 0 ? 'saving' : 'saved'
}

export function useSync(): SyncApi {
  const data = usePhone()
  const trouble = useSyncExternalStore(sync.subscribe, sync.trouble)
  const waiting = useLiveQuery(() => orReadable(() => countWaiting(db)), [], 0)
  return useMemo(() => {
    const { state } = data
    if (!state?.user) return { state: 'local', waiting: 0, lastSaved: null, syncNow: sync.syncNow }
    return {
      state: syncState(data, trouble, waiting),
      waiting,
      lastSaved: state.lastSaved,
      syncNow: sync.syncNow,
    }
  }, [data, trouble, waiting])
}
