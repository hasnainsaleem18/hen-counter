/** The only way to write a record: the record, its log line and the outbox in one step. */
import { v4 as uuid } from 'uuid'
import type { HenDb, Waiting } from './db.ts'
import { Readable } from './errors.ts'
import { checkNumber } from './numbers.ts'
import type { HenRecord, LogLine, Snapshot, User } from './types.ts'

/** Taps on plus that follow each other within this time become one change. */
export const GROWS_FOR = 4000

const A_DAY = 24 * 3600_000

export interface Write {
  recordId: string
  /** null deletes the record. */
  data: Snapshot | null
  undoes?: string
  growsUntil?: number
}

export const snapshot = ({ kind, n, byHand, day, at }: Snapshot): Snapshot => ({ kind, n, byHand, day, at })

/** What a record holds now, or null when it is not there. */
export const holds = (record: HenRecord | undefined): Snapshot | null =>
  record && !record.deleted ? snapshot(record) : null

export const same = (a: Snapshot | null, b: Snapshot | null): boolean =>
  a === b ||
  (!!a && !!b && a.kind === b.kind && a.n === b.n && a.byHand === b.byHand && a.day === b.day && a.at === b.at)

/** The record after this change. */
export function withChange(record: HenRecord | undefined, change: Omit<Waiting, 'seq'>): HenRecord | undefined {
  const { shedId, recordId: id, data, by, byName } = change
  if (data) return { id, shedId, ...data, by, byName, deleted: false, rev: record?.rev ?? 0 }
  return record && { ...record, by, byName, deleted: true }
}

/** The clock is checked both ways, so a phone whose clock was set back does not hold a change for years. */
export const isGrowing = ({ tried, growsUntil }: Pick<Waiting, 'tried' | 'growsUntil'>, now: number): boolean =>
  !tried && growsUntil > now && growsUntil - now <= GROWS_FOR

/** A shed that is open for changes. Lives only inside `change`. */
export class OpenShed {
  constructor(
    private readonly db: HenDb,
    readonly id: string,
    private readonly user: User | null,
  ) {}

  records(): Promise<HenRecord[]> {
    return this.db.records.where('shedId').equals(this.id).toArray()
  }

  recordsOfDay(day: string): Promise<HenRecord[]> {
    return this.db.records.where({ shedId: this.id, day }).toArray()
  }

  record(recordId: string): Promise<HenRecord | undefined> {
    return this.db.records.get([this.id, recordId])
  }

  line(changeId: string): Promise<LogLine | undefined> {
    return this.db.log.get([this.id, changeId])
  }

  linesUndoing(changeId: string): Promise<LogLine[]> {
    return this.db.log.where({ shedId: this.id, undoes: changeId }).toArray()
  }

  /** Now, or just after the latest record when another phone's clock is ahead: the order of records decides what is missing. */
  async nextAt(): Promise<number> {
    const now = Date.now()
    const ahead = await this.db.records
      .where('[shedId+at]')
      .between([this.id, now], [this.id, now + A_DAY])
      .last()
    return ahead ? ahead.at + 1 : now
  }

  /** At most one write for each record. */
  async write(writes: Write[]): Promise<void> {
    const old = await this.db.records.bulkGet(writes.map((w): [string, string] => [this.id, w.recordId]))
    const at = Date.now()
    const by = this.user?.id ?? null
    const byName = this.user?.name ?? null
    const records: HenRecord[] = []
    const lines: LogLine[] = []
    const waiting: Omit<Waiting, 'seq'>[] = []
    writes.forEach(({ recordId, data, undoes = null, growsUntil = 0 }, i) => {
      const id = uuid()
      const before = holds(old[i])
      const change = { id, shedId: this.id, recordId, data, undoes, at, by, byName, tried: false, growsUntil }
      const record = withChange(old[i], change)
      if (!record) return
      const action = data ? (before ? 'edit' : 'add') : 'delete'
      records.push(record)
      lines.push({ id, shedId: this.id, recordId, action, before, after: data, undoes, by, byName, at, rev: 0 })
      waiting.push(change)
    })
    await this.db.records.bulkPut(records)
    await this.db.log.bulkAdd(lines)
    await this.db.outbox.bulkAdd(waiting)
  }

  /** Adds eggs to the last change instead of making a new one. false: that change cannot take them. */
  async grow(day: string, eggs: number): Promise<boolean> {
    const now = Date.now()
    const last = await this.db.outbox.where('shedId').equals(this.id).last()
    if (!last?.data || last.data.day !== day || !isGrowing(last, now)) return false
    const n = last.data.n + eggs
    const record: [string, string] = [this.id, last.recordId]
    const line: [string, string] = [this.id, last.id]
    if (n === 0) {
      await this.db.records.delete(record)
      await this.db.log.delete(line)
      await this.db.outbox.delete(last.seq)
      return true
    }
    if (checkNumber(last.data.kind, n)) return false
    const data = { ...last.data, n, at: now }
    await this.db.records.update(record, { n, at: now })
    await this.db.log.update(line, { after: data, at: now })
    await this.db.outbox.update(last.seq, { data, at: now, growsUntil: now + GROWS_FOR })
    return true
  }
}

let askedToKeep = false

/** Without this a phone that runs out of space may throw the records away. */
function keepForGood(): void {
  if (askedToKeep) return
  askedToKeep = true
  navigator.storage?.persist?.().catch(() => undefined)
}

export async function change<T>(db: HenDb, shedId: string, work: (shed: OpenShed) => Promise<T>): Promise<T> {
  const value = await db.inOneStep(async () => {
    const shed = await db.sheds.get(shedId)
    if (!shed || shed.problem === 'removed') throw new Readable('This shed is not on this phone any more.')
    if (shed.role === 'viewer') throw new Readable('You can look at this shed, but not change it.')
    return work(new OpenShed(db, shedId, (await db.state()).user))
  })
  keepForGood()
  return value
}
