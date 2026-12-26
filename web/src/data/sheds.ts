import { v4 as uuid } from 'uuid'
import type { SharedShed } from './api.ts'
import { change } from './changes.ts'
import { dayOf } from './days.ts'
import type { HenDb, StoredShed } from './db.ts'
import { Readable } from './errors.ts'
import { checkNumber } from './numbers.ts'
import type { Shed } from './types.ts'

const LONGEST_NAME = 60

function checkedName(name: string): string {
  const trimmed = name.replace(/\p{Cc}/gu, ' ').trim()
  if (!trimmed) throw new Readable('Enter a name for the shed.')
  if (trimmed.length > LONGEST_NAME) throw new Readable(`Use ${LONGEST_NAME} letters or fewer.`)
  return trimmed
}

/** What the screens may see of a shed. */
export const plain = ({ id, name, role, people, shared }: StoredShed): Shed => ({ id, name, role, people, shared })

export async function createShed(db: HenDb, name: string, hens: number | null): Promise<Shed> {
  const checked = checkedName(name)
  const wrong = hens === null ? null : checkNumber('start', hens)
  if (wrong) throw new Readable(wrong)
  return db.inOneStep(async () => {
    const shed: StoredShed = {
      id: uuid(),
      name: checked,
      role: 'owner',
      people: 1,
      shared: false,
      cursor: 0,
      ready: true,
      guest: (await db.state()).user === null,
      renamed: false,
      problem: null,
    }
    await db.sheds.add(shed)
    await db.remember({ shedId: shed.id })
    if (hens !== null) {
      const at = Date.now()
      const data = { kind: 'start' as const, n: hens, byHand: 0, day: dayOf(at), at }
      await change(db, shed.id, (open) => open.write([{ recordId: uuid(), data }]))
    }
    return plain(shed)
  })
}

/** The new name is saved here first. A shed in an account sends it with the next sync. */
export async function renameShed(db: HenDb, shedId: string, name: string): Promise<void> {
  const checked = checkedName(name)
  await change(db, shedId, async () => {
    const shed = await db.sheds.get(shedId)
    if (shed && shed.name !== checked) await db.sheds.update(shedId, { name: checked, renamed: shed.shared })
  })
}

export async function allSheds(db: HenDb): Promise<StoredShed[]> {
  return (await db.sheds.toArray()).sort((a, b) => a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1))
}

/** Changes, new sheds and new names that the account does not have yet. */
export async function countWaiting(db: HenDb): Promise<number> {
  const sheds = await db.sheds.toArray()
  return (await db.outbox.count()) + sheds.filter((s) => !s.shared || s.renamed).length
}

const holdsNothing = async (db: HenDb, shedId: string): Promise<boolean> =>
  (await db.records
    .where('shedId')
    .equals(shedId)
    .filter((r) => r.kind !== 'start' && !r.deleted)
    .count()) === 0

/**
 * Brings the sheds on this phone in line with the account. sharedBefore: the sheds that were in the account when the
 * list was asked for. Only those can be missing from it, because one that was joined since is not in an older list.
 */
export function takeShedList(db: HenDb, userId: string, list: SharedShed[], sharedBefore: string[]): Promise<void> {
  return db.inOneStep(async () => {
    if ((await db.state()).user?.id !== userId) return
    for (const shed of list) {
      const here = await db.sheds.get(shed.id)
      const base = here ?? { cursor: 0, ready: false, guest: false, renamed: false, problem: null }
      // A name that was changed here and not sent yet is newer than the one in the list.
      const name = here && (here.renamed || !here.shared) ? here.name : shed.name
      const problem = base.problem === 'removed' ? null : base.problem
      await db.sheds.put({ ...base, ...shed, name, renamed: name !== shed.name, shared: true, guest: false, problem })
    }
    for (const id of sharedBefore) {
      if (!list.some((s) => s.id === id)) await db.sheds.update(id, { problem: 'removed' })
    }
    // A shed that was only started to try the app out would be one shed too many for somebody who already has one.
    if (list.length === 0) return
    for (const shed of await db.sheds.filter((s) => s.guest).toArray()) {
      if (await holdsNothing(db, shed.id)) await db.forget(shed.id)
    }
  })
}
