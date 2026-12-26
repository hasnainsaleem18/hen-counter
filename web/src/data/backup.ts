/** Backup files: making them, checking them, and putting their records back. The formats are in docs/contract.md. */
import { v5 as uuidFrom, validate as isUuid } from 'uuid'
import { change, holds, same, type Write } from './changes.ts'
import { dayOf, isDay, noonOf } from './days.ts'
import type { HenDb } from './db.ts'
import { orReadable, outcome, Readable } from './errors.ts'
import { checkNumber, inOrder, KINDS } from './numbers.ts'
import type { Backup, Outcome, RecordKind } from './types.ts'

const APP = 'hen-counter'
const VERSION = 2
const LARGEST_FILE = 10 * 1024 * 1024
const MOST_RECORDS = 50_000
const A_DAY = 24 * 3600_000

/** Ids of the old site become ids of this app with it. Changing it would bring old records back a second time. */
const OLD_SITE = '1b55eb2f-ece3-4f9e-af30-34648256afe9'

type BackupRecord = Backup['records'][number]

const NOT_A_BACKUP = 'This is not a backup of the hen counter.'
const DAMAGED = 'This backup is damaged, so it cannot be used.'
const TOO_BIG = 'This file is too big to be a backup.'
const NOT_YET = 'This backup has a date that has not come yet. Check the date on this phone.'
const TOO_NEW = 'This backup was made by a newer version of the app. Open the app again to update it.'

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

function must(right: boolean): asserts right {
  if (!right) throw new Readable(DAMAGED)
}

export async function makeBackup(db: HenDb, shedId: string): Promise<{ name: string; blob: Blob }> {
  const shed = await db.sheds.get(shedId)
  const records = (await db.records.where('shedId').equals(shedId).toArray())
    .filter((r) => !r.deleted)
    .sort(inOrder)
    .map(({ id, kind, n, byHand, day, at }) => ({ id, kind, n, by_hand: byHand, day, at }))
  const made = Date.now()
  const content = { app: APP, v: VERSION, shed: { name: shed?.name ?? null }, made, records }
  return { name: `hens-${dayOf(made)}.json`, blob: new Blob([JSON.stringify(content)], { type: 'application/json' }) }
}

/** The server refuses such dates, so the records would disappear again after the next sync. */
function checkDates(records: BackupRecord[]): void {
  const latest = Date.now() + A_DAY
  if (records.some((r) => r.at > latest || r.day > dayOf(latest))) throw new Readable(NOT_YET)
}

function readRecord(x: unknown): BackupRecord {
  must(isObject(x))
  const { id, kind, n, by_hand: byHand, day, at } = x
  must(typeof id === 'string' && isUuid(id))
  must(KINDS.includes(kind as RecordKind))
  must(typeof n === 'number' && checkNumber(kind as RecordKind, n) === null)
  must(Number.isInteger(byHand) && (byHand as number) >= 0 && (byHand as number) <= (kind === 'count' ? n : 0))
  must(isDay(day))
  must(Number.isInteger(at) && (at as number) >= 0)
  return { id: id.toLowerCase(), kind: kind as RecordKind, n, byHand: byHand as number, day, at: at as number }
}

interface OldEntry {
  id: string
  at: number
  k: 'start' | 'new' | 'died' | 'count' | 'found'
  n: number
}

function readOldEntry(x: unknown): OldEntry {
  must(isObject(x))
  const { id, at, k, n } = x
  must(typeof id === 'string')
  must(typeof at === 'number' && Number.isFinite(at) && at >= 0)
  must(typeof k === 'string' && k !== 'eggs' && KINDS.includes(k as RecordKind))
  // The old site allowed 0 for every kind.
  must(typeof n === 'number' && checkNumber('count', n) === null)
  return { id, at: Math.floor(at), k: k as OldEntry['k'], n }
}

/**
 * The old site went by the place in its list, saved several things in the same millisecond, and took "found" for
 * "nothing is missing any more", whatever its number said. Here the time decides and the number counts, so every time
 * is moved after the one before, and "found" covers all that was missing at that point.
 */
function fromOldLog(log: OldEntry[]): BackupRecord[] {
  let before = -1
  let hens = 0
  let expected: number | null = null
  let found = 0
  return log.flatMap(({ id, at, k, n: saved }) => {
    let n = saved
    if (k === 'count') {
      expected = n
      found = 0
    } else if (k === 'found') {
      n = Math.max(n, expected === null ? 0 : hens - expected - found)
      found += n
    } else {
      const more = k === 'died' ? -n : n
      hens += more
      if (expected !== null && k !== 'start') expected += more
    }
    if (checkNumber(k, n)) return []
    before = Math.max(at, before + 1)
    return [{ id: uuidFrom(`log ${id}`, OLD_SITE), kind: k, n, byHand: 0, day: dayOf(at), at: before }]
  })
}

/** The old site only knew the day of the eggs, not the time. */
function fromOldEggs(eggs: Record<string, unknown>): BackupRecord[] {
  return Object.entries(eggs).flatMap(([day, n]) => {
    must(isDay(day))
    must(typeof n === 'number' && checkNumber('count', n) === null)
    if (n === 0) return []
    const at = Math.min(noonOf(day), Date.now())
    return [{ id: uuidFrom(`eggs ${day}`, OLD_SITE), kind: 'eggs' as const, n, byHand: 0, day, at }]
  })
}

function readContent(content: unknown): Backup {
  if (!isObject(content)) throw new Readable(NOT_A_BACKUP)
  if (content.app === APP) {
    if (typeof content.v === 'number' && content.v > VERSION) throw new Readable(TOO_NEW)
    if (content.v !== VERSION || !Array.isArray(content.records)) throw new Readable(NOT_A_BACKUP)
    if (content.records.length > MOST_RECORDS) throw new Readable(TOO_BIG)
    const name = isObject(content.shed) && typeof content.shed.name === 'string' ? content.shed.name : null
    return { name, records: content.records.map(readRecord) }
  }
  if (content.v !== 1 || !Array.isArray(content.log) || !isObject(content.eggs)) throw new Readable(NOT_A_BACKUP)
  if (content.log.length > MOST_RECORDS) throw new Readable(TOO_BIG)
  return { name: null, records: [...fromOldLog(content.log.map(readOldEntry)), ...fromOldEggs(content.eggs)] }
}

export const readBackup = (file: File): Promise<Outcome<Backup>> =>
  outcome(async () => {
    if (file.size > LARGEST_FILE) throw new Readable(TOO_BIG)
    let content: unknown
    try {
      content = JSON.parse(await file.text())
    } catch {
      throw new Readable(NOT_A_BACKUP)
    }
    const backup = readContent(content)
    must(new Set(backup.records.map((r) => r.id)).size === backup.records.length)
    checkDates(backup.records)
    return backup
  })

/** Afterwards the shed holds what the backup holds. Records that are the same already are left alone. */
export const bringBack = (db: HenDb, shedId: string, backup: Backup): Promise<void> =>
  orReadable(() =>
    change(db, shedId, async (shed) => {
      const here = new Map((await shed.records()).map((r) => [r.id, r]))
      const kept = new Set(backup.records.map((r) => r.id))
      const deletes: Write[] = [...here.values()]
        .filter((r) => !r.deleted && !kept.has(r.id))
        .map((r) => ({ recordId: r.id, data: null }))
      const puts: Write[] = backup.records.flatMap(({ id, ...data }) => {
        const old = here.get(id)
        must(!old || old.kind === data.kind)
        return same(holds(old), data) ? [] : [{ recordId: id, data }]
      })
      await shed.write([...deletes, ...puts])
    }),
  )
