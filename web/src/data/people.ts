/** Who can open a shed. Only the server knows, so nothing here works without internet. */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ApiError } from './api.ts'
import { outcome, Readable } from './errors.ts'
import { phone } from './phone.ts'
import { usePhone } from './session.tsx'
import { takeShedList } from './sheds.ts'
import type { InviteInfo, Outcome, PeopleApi, Person, Shed } from './types.ts'

const { db, api, sync } = phone

const INVITE_GONE = 'This invite was used already or is too old. Ask for a new one.'

/** A session that turns out to be over is noted by the next sync, so the app asks to sign in again. */
async function noticing<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work()
  } catch (e) {
    if (e instanceof ApiError && e.reason === 'signed-out') void sync.run()
    throw e
  }
}

async function forInvite<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await noticing(work)
  } catch (e) {
    throw e instanceof ApiError && e.reason === 'not-found' ? new Readable(INVITE_GONE) : e
  }
}

export const lookUpInvite = (token: string): Promise<Outcome<InviteInfo>> =>
  outcome(() => forInvite(() => api.lookUpInvite(token)))

export const acceptInvite = (token: string): Promise<Outcome<Shed>> =>
  outcome(async () => {
    const shed = await forInvite(() => api.acceptInvite(token))
    await db.inOneStep(async () => {
      const { user } = await db.state()
      if (user) await takeShedList(db, user.id, [shed], [])
      await db.remember({ shedId: shed.id })
    })
    void sync.run()
    return { ...shed, shared: true }
  })

interface Loaded {
  shedId: string
  people: Person[] | null
}

export function usePeople(): PeopleApi {
  const { state, current } = usePhone()
  const userId = state?.user?.id ?? null
  // A shed that is not in an account has nobody else in it, and the server cannot be asked about it.
  const shedId = userId && current?.shared && !current.problem ? current.id : null
  const [loaded, setLoaded] = useState<Loaded | null>(null)

  const load = useCallback(async (): Promise<void> => {
    if (!shedId) return
    try {
      const people = await noticing(() => api.people(shedId))
      setLoaded({ shedId, people: people.map((p) => ({ ...p, you: p.id === userId })) })
      await db.sheds.update(shedId, { people: people.length })
    } catch (e) {
      if (!(e instanceof ApiError)) throw e
      // A list from a moment ago is better than none.
      setLoaded((before) => (before?.shedId === shedId ? before : { shedId, people: null }))
    }
  }, [shedId, userId])

  useEffect(() => {
    const again = () => void (document.hidden || load())
    again()
    window.addEventListener('online', again)
    document.addEventListener('visibilitychange', again)
    return () => {
      window.removeEventListener('online', again)
      document.removeEventListener('visibilitychange', again)
    }
  }, [load])

  return useMemo((): PeopleApi => {
    const changing = (work: (id: string) => Promise<void>): Promise<Outcome> =>
      outcome(async () => {
        if (!shedId) throw new Readable('This shed is only on this phone.')
        await noticing(() => work(shedId))
      })
    const here = loaded?.shedId === shedId ? loaded : null
    return {
      loading: shedId !== null && here === null,
      people: here?.people ?? null,
      invite: (role) =>
        outcome(async () => {
          if (!shedId) throw new Readable('This shed is only on this phone.')
          const { token, expiresAt } = await noticing(() => api.invite(shedId, role))
          return { url: `${window.location.origin}/join/${token}`, expiresAt }
        }),
      setRole: (id, role) =>
        changing(async (shed) => {
          await api.setRole(shed, id, role)
          await load()
        }),
      remove: (id) =>
        changing(async (shed) => {
          await api.removePerson(shed, id)
          await (id === userId ? db.forget(shed) : load())
        }),
    }
  }, [shedId, userId, loaded, load])
}
