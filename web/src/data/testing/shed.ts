import { HenDb } from '../db.ts'
import { createShed } from '../sheds.ts'
import type { HenRecord } from '../types.ts'

let phones = 0

/** A phone that was never used before. */
export const newDb = (): HenDb => new HenDb(`test-phone-${(phones += 1)}`)

/** A phone with one shed. */
export async function newShed(): Promise<{ db: HenDb; shedId: string }> {
  const db = newDb()
  const shed = await createShed(db, 'Home shed')
  return { db, shedId: shed.id }
}

export const recordsOf = (db: HenDb, shedId: string): Promise<HenRecord[]> =>
  db.records.where('shedId').equals(shedId).toArray()
