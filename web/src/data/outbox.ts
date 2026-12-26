/** The phone's side of a sync: what is sent, and what an answer does to the records. Nothing here talks to the server. */
import type { SyncAnswer } from './api.ts'
import { isGrowing, withChange } from './changes.ts'
import type { HenDb, Waiting } from './db.ts'
import type { HenRecord } from './types.ts'

export const LARGEST_BATCH = 200

export interface Batch {
  cursor: number
  changes: Waiting[]
}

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

/**
 * The server is behind this phone, which only happens when its database was brought back from an older copy. The log of
 * this phone may have changes that got lost there, so all of it waits again, under the old ids and before what waits
 * already: the server skips what it still has. Everything else is fetched from the beginning.
 */
export function startAgain(db: HenDb, shedId: string): Promise<void> {
  return db.inOneStep(async () => {
    const shed = await db.sheds.get(shedId)
    if (!shed) return
    await db.known.where('shedId').equals(shedId).delete()
    await db.sheds.update(shedId, { cursor: 0 })
    if (shed.role === 'viewer') return
    const confirmed = (await db.log.where('shedId').equals(shedId).toArray()).filter((l) => l.rev > 0)
    const waiting = await db.outbox.where('shedId').equals(shedId).toArray()
    await db.outbox.bulkDelete(waiting.map((w) => w.seq))
    await db.outbox.bulkAdd([
      ...confirmed
        .sort((a, b) => a.rev - b.rev)
        .map(({ id, recordId, after: data, undoes, at, by, byName }) => {
          return { id, shedId, recordId, data, undoes, at, by, byName, tried: true, growsUntil: 0 }
        }),
      ...waiting.map(({ seq: _seq, ...change }) => change),
    ])
  })
}

/**
 * Takes in an answer. For every record it touches: the server's version, with the changes that still wait on top.
 * An answer that comes late or twice does no harm, because the server's version only moves forward. Returns how many
 * changes of the batch are settled now.
 */
export function settle(
  db: HenDb,
  shedId: string,
  batch: Batch,
  answer: SyncAnswer,
): Promise<{ applied: number; refused: number }> {
  return db.inOneStep(async () => {
    const shed = await db.sheds.get(shedId)
    // Signed out and in again meanwhile: the shed starts from nothing, and this answer would leave a hole in it.
    if (!shed || shed.cursor < batch.cursor) return { applied: 0, refused: 0 }
    const applied = new Set(answer.applied)
    const refused = new Set(answer.refused)
    const inShed = (id: string): [string, string] => [shedId, id]
    // Another tab may have settled some of them already.
    const settled = (await db.outbox.bulkGet(batch.changes.map((c) => c.seq))).filter(
      (w) => w !== undefined && (applied.has(w.id) || refused.has(w.id)),
    ) as Waiting[]
    const touched = [...new Set([...settled.map((w) => w.recordId), ...answer.records.map((r) => r.id)])]
    const keys = touched.map(inShed)
    const waiting = await db.outbox.where('[shedId+recordId]').anyOf(keys).sortBy('seq')
    const known = new Map<string, HenRecord | undefined>()
    ;(await db.known.bulkGet(keys)).forEach((record, i) => known.set(touched[i]!, record))

    // With many changes the record itself may only come with a later answer, so an applied change counts at once.
    for (const w of settled) if (applied.has(w.id)) known.set(w.recordId, withChange(known.get(w.recordId), w))
    for (const r of answer.records) if (r.rev > (known.get(r.id)?.rev ?? 0)) known.set(r.id, r)

    const shown = new Map(known)
    for (const w of waiting) {
      if (!applied.has(w.id) && !refused.has(w.id)) shown.set(w.recordId, withChange(shown.get(w.recordId), w))
    }

    await db.known.bulkPut([...known.values()].filter((r) => r !== undefined))
    await db.records.bulkPut([...shown.values()].filter((r) => r !== undefined))
    await db.records.bulkDelete(touched.filter((id) => !shown.get(id)).map(inShed))
    await db.log.bulkPut(answer.log)
    await db.log.bulkDelete([...refused].map(inShed))
    await db.outbox.bulkDelete(settled.map((w) => w.seq))
    const takenBack = settled.filter((w) => refused.has(w.id)).length
    await db.sheds.update(shedId, {
      cursor: Math.max(shed.cursor, answer.cursor),
      ready: shed.ready || !answer.more,
      problem: shed.problem ?? (takenBack ? 'refused' : null),
    })
    return { applied: settled.length - takenBack, refused: takenBack }
  })
}
