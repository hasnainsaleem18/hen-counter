/** The phone's side of a sync: what is sent, and what an answer does to the records. Nothing here talks to the server. */
import { v4 as uuid } from 'uuid'
import type { SyncAnswer } from './api.ts'
import { holds, isGrowing, same, withChange } from './changes.ts'
import type { HenDb, Waiting } from './db.ts'
import type { HenRecord } from './types.ts'

export const LARGEST_BATCH = 200

export interface Batch {
  cursor: number
  changes: Waiting[]
}

type Versions = Map<string, HenRecord | undefined>

/**
 * The oldest waiting changes. They are marked in the same step, before they leave the phone: from then on the server
 * may have them. A change that may still take more eggs stays here, unless evenGrowing. null: the shed is gone.
 */
export function takeBatch(db: HenDb, shedId: string, evenGrowing: boolean): Promise<Batch | null> {
  return db.inOneStep(async () => {
    const shed = await db.sheds.get(shedId)
    if (!shed) return null
    const changes = await db.outbox.where('shedId').equals(shedId).limit(LARGEST_BATCH).toArray()
    const last = changes.at(-1)
    if (last && !evenGrowing && isGrowing(last, Date.now())) changes.pop()
    const fresh = changes.filter((c) => !c.tried).map((c) => ({ ...c, tried: true }))
    await db.outbox.bulkPut(fresh)
    return { cursor: shed.cursor, changes }
  })
}

const there = (versions: Versions): HenRecord[] => [...versions.values()].filter((r) => r !== undefined)

/** What the screens show: what the server said, with the waiting changes on top. waiting: oldest first. */
function shownWith(known: Versions, waiting: Waiting[]): Versions {
  const shown = new Map(known)
  for (const w of waiting) shown.set(w.recordId, withChange(shown.get(w.recordId), w))
  return shown
}

/**
 * The server was behind this phone, which only happens when its database was brought back from an older copy. onServer
 * is all it has now. What it lost waits again, as new changes and before what waits already.
 */
export function giveBack(db: HenDb, shedId: string, cursor: number, onServer: HenRecord[]): Promise<void> {
  return db.inOneStep(async () => {
    if (!(await db.sheds.get(shedId))) return
    const known: Versions = new Map(onServer.map((r) => [r.id, r]))
    const lost = (await db.known.where('shedId').equals(shedId).toArray())
      // A deleted record that the server does not have at all is no loss, and it would refuse to delete it.
      .filter((r) => r.rev > (known.get(r.id)?.rev ?? 0) && !same(holds(r), holds(known.get(r.id))))
    const waiting = await db.outbox.where('shedId').equals(shedId).toArray()
    await db.outbox.bulkDelete(waiting.map((w) => w.seq))
    await db.outbox.bulkAdd([
      ...lost.map((r) => {
        return { id: uuid(), shedId, recordId: r.id, data: holds(r), at: Date.now(), tried: true, growsUntil: 0 }
      }),
      ...waiting.map(({ seq: _seq, ...change }) => change),
    ])

    const shown = shownWith(known, await db.outbox.where('shedId').equals(shedId).toArray())
    for (const [table, versions] of [
      [db.known, known],
      [db.records, shown],
    ] as const) {
      await table.where('shedId').equals(shedId).delete()
      await table.bulkPut(there(versions))
    }
    await db.sheds.update(shedId, { cursor })
  })
}

/**
 * Takes in an answer. For every record it touches: the server's version, with the changes that still wait on top.
 * An answer that comes late or twice does no harm, because the server's version only moves forward. Returns how many
 * changes of the batch are settled now.
 */
export function settle(db: HenDb, shedId: string, batch: Batch, answer: SyncAnswer): Promise<number> {
  return db.inOneStep(async () => {
    const shed = await db.sheds.get(shedId)
    // Signed out and in again meanwhile: the shed starts from nothing, and this answer would leave a hole in it.
    if (!shed || shed.cursor < batch.cursor) return 0
    const applied = new Set(answer.applied)
    const refused = new Set(answer.refused)
    const isSettled = (w: Waiting) => applied.has(w.id) || refused.has(w.id)
    const inShed = (id: string): [string, string] => [shedId, id]
    // Another tab may have settled some of them already.
    const settled = (await db.outbox.bulkGet(batch.changes.map((c) => c.seq))).filter(
      (w) => w !== undefined && isSettled(w),
    ) as Waiting[]
    const touched = [...new Set([...settled.map((w) => w.recordId), ...answer.records.map((r) => r.id)])]
    const keys = touched.map(inShed)
    const waiting = await db.outbox.where('[shedId+recordId]').anyOf(keys).sortBy('seq')
    const before = await db.known.bulkGet(keys)
    const known: Versions = new Map(touched.map((id, i) => [id, before[i]]))

    // With many changes the record itself may only come with a later answer, so an applied change counts at once.
    for (const w of settled) if (applied.has(w.id)) known.set(w.recordId, withChange(known.get(w.recordId), w))
    for (const r of answer.records) if (r.rev > (known.get(r.id)?.rev ?? 0)) known.set(r.id, r)
    const shown = shownWith(
      known,
      waiting.filter((w) => !isSettled(w)),
    )

    await db.known.bulkPut(there(known))
    await db.records.bulkPut(there(shown))
    await db.records.bulkDelete(touched.filter((id) => !shown.get(id)).map(inShed))
    await db.outbox.bulkDelete(settled.map((w) => w.seq))
    await db.sheds.update(shedId, {
      cursor: Math.max(shed.cursor, answer.cursor),
      ready: shed.ready || !answer.more,
      problem: shed.problem ?? (settled.some((w) => refused.has(w.id)) ? 'refused' : null),
    })
    return settled.length
  })
}
