/** Signing up, in and out, and what each of them means for the sheds on this phone. */
import { type Api, ApiError } from './api.ts'
import type { HenDb } from './db.ts'
import { outcome, Readable } from './errors.ts'
import { countWaiting, takeShedList } from './sheds.ts'
import type { Sync } from './sync.ts'
import type { Outcome, User } from './types.ts'

export interface Phone {
  db: HenDb
  api: Api
  sync: Sync
}

const tidy = (email: string): string => email.trim().toLowerCase()

/** Changes that were made for one account must never end up in another one. */
async function checkNobodyElseWaits({ db }: Phone, email: string): Promise<void> {
  const { user } = await db.state()
  if (!user || tidy(user.email) === tidy(email)) return
  const waiting = await countWaiting(db)
  if (waiting === 0) return
  const changes = waiting === 1 ? '1 change on this phone that was' : `${waiting} changes on this phone that were`
  throw new Readable(`${user.name} has ${changes} not sent yet. Sign in as ${user.name} first, or sign out.`)
}

async function settleIn({ db, sync }: Phone, user: User, sheds: Parameters<typeof takeShedList>[2]): Promise<void> {
  await db.inOneStep(async () => {
    const before = (await db.state()).user
    if (before && before.id !== user.id) await db.forgetEverything()
    await db.remember({ user, expired: false, leaving: false })
    await takeShedList(db, user.id, sheds, [])
  })
  void sync.run()
}

/** The account's list of sheds is part of signing in, so the app never shows "set up your shed" to somebody who has one. */
export const signIn = (phone: Phone, email: string, password: string): Promise<Outcome> =>
  outcome(async () => {
    await checkNobodyElseWaits(phone, email)
    await phone.api.login(email.trim(), password)
    const { user, sheds } = await phone.api.me()
    await settleIn(phone, user, sheds)
  })

export const signUp = (phone: Phone, name: string, email: string, password: string): Promise<Outcome> =>
  outcome(async () => {
    await checkNobodyElseWaits(phone, email)
    const user = await phone.api.register(name.trim(), email.trim(), password)
    await settleIn(phone, user, [])
  })

export const signOut = ({ db, api, sync }: Phone, force: boolean): Promise<Outcome> =>
  outcome(async () => {
    if (!(await db.state()).user) return
    if (!force && (await countWaiting(db)) > 0) {
      await sync.run({ evenGrowing: true })
      const waiting = await countWaiting(db)
      const changes = waiting === 1 ? '1 change was' : `${waiting} changes were`
      if (waiting > 0) throw new Readable(`${changes} not sent yet. If you sign out now, they are lost.`)
    }
    // The phone first: an answer that is still on its way must find nothing to write to.
    await db.inOneStep(async () => {
      await db.forgetEverything()
      await db.remember({ leaving: true })
    })
    try {
      await api.logout()
      await db.remember({ leaving: false })
    } catch (e) {
      if (!(e instanceof ApiError)) throw e
    }
  })
