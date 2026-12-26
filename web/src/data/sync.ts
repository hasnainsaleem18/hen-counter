/** Sends what waits and gets what is new. Knows nothing about React. */
import { report } from '@/alerts'
import { type Api, ApiError } from './api.ts'
import type { HenDb, StoredShed } from './db.ts'
import { giveBack, settle, splitAt, takeBatch } from './outbox.ts'
import { takeShedList } from './sheds.ts'
import type { HenRecord } from './types.ts'

const EVERY = 60_000
const LONGEST_PAUSE = 60_000
/** Longer than the longest call, so another tab that still works is not disturbed. */
const LONGEST_WAIT_FOR_TAB = 40_000

/** Why the last try did not work. offline: no answer. server: it answered, but not as it should. */
export type Trouble = 'offline' | 'server' | null

export interface Sync {
  /** Joins a run that is going on and makes it look once more. Never rejects: see trouble(). */
  run(o?: { evenGrowing?: boolean }): Promise<void>
  /** The person was told about problems: clears them, takes sheds that are gone off the phone, and runs. */
  syncNow(): Promise<void>
  /** The next run also asks the account which sheds there are. */
  lookAgain(): void
  /** After every write. wait: how long more taps may still follow, in ms. */
  wrote(wait: number): void
  /** Runs by itself from now on. Returns the way to stop it. */
  start(): () => void
  trouble(): Trouble
  subscribe(listener: () => void): () => void
}

export function createSync({
  db,
  api,
  locks = navigator.locks,
}: {
  db: HenDb
  api: Api
  locks?: LockManager | undefined
}): Sync {
  let flight: Promise<void> | null = null
  let again = false
  let sendGrowing = false
  let lookAtAccount = true

  let trouble: Trouble = null
  let failures = 0
  const listeners = new Set<() => void>()

  let started = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let eggsDue = 0

  function setTrouble(now: Trouble): void {
    trouble = now
    listeners.forEach((tell) => tell())
  }

  async function readAccount(): Promise<void> {
    const before = (await db.state()).user
    const sharedBefore = (await db.sheds.toArray()).filter((s) => s.shared).map((s) => s.id)
    const { user, sheds } = await api.me()
    // Changes that were made for one account must never end up in another one.
    if (user.id !== before?.id) throw new ApiError('signed-out')
    await takeShedList(db, user.id, sheds, sharedBefore)
    lookAtAccount = false
  }

  const alter = (shedId: string, how: (shed: StoredShed) => Partial<StoredShed>): Promise<unknown> =>
    db.sheds
      .where('id')
      .equals(shedId)
      .modify((shed) => void Object.assign(shed, how(shed)))

  async function sendShed(shed: StoredShed): Promise<void> {
    const { name } = await api.createShed(shed.id, shed.name)
    await alter(shed.id, (now) => ({ shared: true, guest: false, renamed: now.name !== name }))
  }

  async function sendName(shed: StoredShed): Promise<void> {
    try {
      const { name } = await api.renameShed(shed.id, shed.name)
      await alter(shed.id, (now) => ({ renamed: now.name !== name && now.name !== shed.name }))
    } catch (e) {
      if (!(e instanceof ApiError) || e.reason !== 'refused') throw e
      await alter(shed.id, () => ({ renamed: false, problem: 'refused' }))
      await readAccount()
    }
  }

  /** Page by page everything the server has now, so that nothing on the phone changes before all of it is here. */
  async function startAgain(shedId: string): Promise<void> {
    const onServer: HenRecord[] = []
    let answer = await api.sync(shedId, 0, [])
    onServer.push(...answer.records)
    while (answer.more) {
      const next = await api.sync(shedId, answer.cursor, [])
      // Brought back once more between two pages: they do not belong together. The next try starts over.
      if (next.cursor <= answer.cursor || splitAt(answer.restores, next.restores) !== null) throw new ApiError('server')
      onServer.push(...next.records)
      answer = next
    }
    await giveBack(db, shedId, answer, onServer)
  }

  async function exchange(shedId: string, evenGrowing: boolean): Promise<void> {
    let more = true
    for (;;) {
      const batch = await takeBatch(db, shedId, evenGrowing)
      if (!batch || (!more && batch.changes.length === 0)) break
      const answer = await api.sync(shedId, batch.cursor, batch.changes)
      // A phone that has seen nothing yet has nothing to compare.
      const isOtherCopy = batch.cursor > 0 && splitAt(batch.restores, answer.restores) !== null
      if (isOtherCopy || answer.cursor < batch.cursor) {
        await startAgain(shedId)
        more = true
        continue
      }
      const settled = await settle(db, shedId, batch, answer)
      more = answer.more
      const moved = settled > 0 || answer.cursor > batch.cursor
      if (!moved && (more || batch.changes.length > 0)) throw new ApiError('server')
    }
  }

  async function syncShed(shedId: string, evenGrowing: boolean): Promise<void> {
    const shed = await db.sheds.get(shedId)
    if (!shed || shed.problem === 'gone') return
    try {
      if (!shed.shared) await sendShed(shed)
      else if (shed.renamed) await sendName(shed)
      await exchange(shedId, evenGrowing)
    } catch (e) {
      if (!(e instanceof ApiError) || e.reason !== 'not-found') throw e
      // A wrong address also answers "not found". Records only leave the phone when the account agrees.
      await readAccount()
      if ((await db.sheds.get(shedId))?.problem !== 'gone') throw new ApiError('server')
    }
  }

  async function leave(): Promise<void> {
    try {
      await api.logout()
    } catch (e) {
      if (!(e instanceof ApiError) || e.reason !== 'signed-out') throw e
    }
    await db.remember({ leaving: false })
  }

  async function syncAll(evenGrowing: boolean): Promise<void> {
    const { user, expired, leaving, shedId } = await db.state()
    if (!user) return leaving ? leave() : undefined
    if (expired) return
    if (lookAtAccount || (await db.sheds.filter((s) => !s.shared).count()) > 0) await readAccount()

    const ids = (await db.sheds.toArray()).map((s) => s.id).sort((a, b) => Number(b === shedId) - Number(a === shedId))
    let failed: ApiError | null = null
    for (const id of ids) {
      try {
        await syncShed(id, evenGrowing)
      } catch (e) {
        if (!(e instanceof ApiError) || e.reason === 'offline' || e.reason === 'signed-out') throw e
        failed ??= e
      }
    }
    if (failed) throw failed
    await db.remember({ lastSaved: Date.now() })
  }

  /** Somebody who signed out or changed the account while a call was on its way does not have to sign in again. */
  const expire = (userId: string | undefined): Promise<void> =>
    db.inOneStep(async () => {
      const { user } = await db.state()
      if (user && user.id === userId) await db.remember({ expired: true })
    })

  async function attempt(evenGrowing: boolean): Promise<void> {
    let userId: string | undefined
    try {
      userId = (await db.state()).user?.id
      await syncAll(evenGrowing)
      failures = 0
      setTrouble(null)
    } catch (e) {
      if (e instanceof ApiError && e.reason === 'signed-out') {
        await expire(userId)
        setTrouble(null)
        return
      }
      if (!(e instanceof ApiError)) console.error(e)
      report(e)
      failures += 1
      setTrouble(e instanceof ApiError && e.reason === 'offline' ? 'offline' : 'server')
    }
  }

  /** Two tabs take turns. If the other one was put to sleep in the middle, this one goes on: sending twice is harmless. */
  async function alone(work: () => Promise<void>): Promise<void> {
    if (!locks) return work()
    let itsTurn = false
    try {
      await locks.request(`sync ${db.name}`, { signal: AbortSignal.timeout(LONGEST_WAIT_FOR_TAB) }, () => {
        itsTurn = true
        return work()
      })
    } catch (e) {
      if (itsTurn) throw e
      await work()
    }
  }

  async function fly(): Promise<void> {
    do {
      again = false
      const evenGrowing = sendGrowing
      sendGrowing = false
      await alone(() => attempt(evenGrowing))
    } while (again)
  }

  function run({ evenGrowing = false } = {}): Promise<void> {
    sendGrowing ||= evenGrowing
    if (flight) again = true
    else {
      flight = fly().finally(() => {
        flight = null
        plan()
      })
    }
    return flight
  }

  function plan(): void {
    clearTimeout(timer)
    if (!started || document.hidden) return
    const pause = trouble ? Math.min(LONGEST_PAUSE, 1000 * 2 ** failures) : EVERY
    const untilEggs = eggsDue - Date.now()
    timer = setTimeout(() => void run(), untilEggs > 0 ? Math.min(pause, untilEggs) : pause)
  }

  function onVisibility(): void {
    if (!document.hidden) {
      lookAtAccount = true
      void run()
      return
    }
    clearTimeout(timer)
    if (eggsDue > Date.now()) void run({ evenGrowing: true })
  }

  const onOnline = () => void run()
  const onOffline = () => setTrouble('offline')

  return {
    run,
    async syncNow() {
      for (const shed of await db.sheds.toArray()) {
        if (shed.problem === 'gone') await db.forget(shed.id)
        else if (shed.problem === 'refused') await db.sheds.update(shed.id, { problem: null })
      }
      await run({ evenGrowing: true })
    },
    lookAgain() {
      lookAtAccount = true
    },
    wrote(wait) {
      if (wait === 0) return void run()
      eggsDue = Date.now() + wait
      plan()
    },
    start() {
      started = true
      lookAtAccount = true
      document.addEventListener('visibilitychange', onVisibility)
      window.addEventListener('online', onOnline)
      window.addEventListener('offline', onOffline)
      void run()
      return () => {
        started = false
        clearTimeout(timer)
        document.removeEventListener('visibilitychange', onVisibility)
        window.removeEventListener('online', onOnline)
        window.removeEventListener('offline', onOffline)
      }
    },
    trouble: () => trouble,
    subscribe(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
  }
}
