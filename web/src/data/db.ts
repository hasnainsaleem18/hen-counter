import Dexie, { type Table } from 'dexie'
import type { HenRecord, LogLine, Shed, Snapshot, User } from './types.ts'

export interface StoredShed extends Shed {
  /** The highest `rev` this phone has seen. */
  cursor: number
  /** Everything the server had was received at least once, so the numbers can be shown. */
  ready: boolean
  /** Made on this phone without an account. */
  guest: boolean
  /** The new name was not sent yet. */
  renamed: boolean
  /** refused: the server took back a change. removed: the person cannot open this shed any more. */
  problem: 'refused' | 'removed' | null
}

/** A change that the server has not confirmed yet. */
export interface Waiting {
  seq: number
  id: string
  shedId: string
  recordId: string
  /** null deletes the record. */
  data: Snapshot | null
  undoes: string | null
  at: number
  by: string | null
  byName: string | null
  /** It left the phone at least once, so the server may already have it: it must never be altered again. */
  tried: boolean
  /** Until then, more eggs may be added to this change instead of making a new one. 0: never. */
  growsUntil: number
}

/** What this phone remembers besides the sheds. */
export interface PhoneState {
  id: 'phone'
  user: User | null
  expired: boolean
  shedId: string | null
  lastSaved: number | null
  /** Signed out without internet: the server still has to be told. */
  leaving: boolean
}

const NEW_PHONE: PhoneState = { id: 'phone', user: null, expired: false, shedId: null, lastSaved: null, leaving: false }

type InShed = [shedId: string, id: string]

export class HenDb extends Dexie {
  declare phone: Table<PhoneState, 'phone'>
  declare sheds: Table<StoredShed, string>
  /** What the screens show: what the server said, with the waiting changes on top. */
  declare records: Table<HenRecord, InShed>
  /** What the server last said about each record. */
  declare known: Table<HenRecord, InShed>
  declare log: Table<LogLine, InShed>
  declare outbox: Table<Waiting, number, Omit<Waiting, 'seq'>>

  constructor(name = 'hen-counter') {
    super(name)
    this.version(1).stores({
      phone: 'id',
      sheds: 'id',
      records: '[shedId+id], shedId, [shedId+day], [shedId+at]',
      known: '[shedId+id], shedId',
      log: '[shedId+id], shedId, [shedId+undoes], [shedId+after.day], [shedId+before.day]',
      outbox: '++seq, shedId, [shedId+recordId]',
    })
  }

  /** Reads and writes everything in one step: all of it is saved, or nothing. */
  inOneStep<T>(work: () => Promise<T>): Promise<T> {
    return this.transaction('rw', this.tables, work)
  }

  async state(): Promise<PhoneState> {
    return (await this.phone.get('phone')) ?? NEW_PHONE
  }

  remember(part: Partial<PhoneState>): Promise<void> {
    return this.transaction('rw', this.phone, async () => {
      await this.phone.put({ ...(await this.state()), ...part })
    })
  }

  /** The changes of one day's records. An edit has the day in both places, so `before` only matters for a delete. */
  async linesOf(shedId: string, day: string): Promise<LogLine[]> {
    const written = this.log.where('[shedId+after.day]').equals([shedId, day])
    const deleted = this.log.where('[shedId+before.day]').equals([shedId, day])
    return [...(await written.toArray()), ...(await deleted.filter((l) => l.after === null).toArray())]
  }

  /** Takes a shed and everything in it off this phone. */
  forget(shedId: string): Promise<void> {
    return this.inOneStep(async () => {
      await this.sheds.delete(shedId)
      for (const table of [this.records, this.known, this.log, this.outbox] as Table[]) {
        await table.where('shedId').equals(shedId).delete()
      }
    })
  }

  forgetEverything(): Promise<void> {
    return this.inOneStep(async () => {
      for (const table of this.tables) await table.clear()
    })
  }
}
