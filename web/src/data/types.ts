/** What the screens may use from the data layer. See docs/contract.md for the rules behind it. */

export type RecordKind = 'count' | 'eggs'

export interface User {
  id: string
  name: string
  email: string
}

export interface Shed {
  id: string
  name: string
  /** false: only on this phone, not in an account. */
  shared: boolean
}

export interface HenRecord {
  id: string
  shedId: string
  kind: RecordKind
  n: number
  byHand: number
  day: string
  at: number
  deleted: boolean
  rev: number
}

export type Snapshot = Pick<HenRecord, 'kind' | 'n' | 'byHand' | 'day' | 'at'>

/** Every call that can go wrong for a reason a person should read returns this. */
export type Outcome<T = undefined> =
  { ok: true; value: T } | { ok: false; message: string; fields?: Record<string, string> }

export interface SessionApi {
  status: 'loading' | 'guest' | 'signed-in' | 'expired'
  user: User | null
  /** The server can send email, so "Forgot your password?" can be shown. */
  canResetPassword: boolean
  signIn(email: string, password: string): Promise<Outcome>
  signUp(name: string, email: string, password: string): Promise<Outcome>
  /** force: also when changes were not sent yet. Without it that is refused with a message. */
  signOut(force?: boolean): Promise<Outcome>
  forgotPassword(email: string): Promise<Outcome>
  resetPassword(token: string, email: string, password: string): Promise<Outcome>
}

export interface ShedsApi {
  loading: boolean
  sheds: Shed[]
  current: Shed | null
  choose(id: string): Promise<void>
  create(name: string): Promise<Shed>
  rename(id: string, name: string): Promise<Outcome>
}

export interface Today {
  day: string
  /** The last one ever saved, also when it was on an earlier day. */
  lastCount: { n: number; at: number; byHand: number } | null
  eggs: number
  eggsYesterday: number
}

export interface MonthDay {
  day: string
  /** The last count of that day, or null when the hens were not counted. */
  hens: number | null
  /** null when no eggs were saved, which is not the same as 0. */
  eggs: number | null
}

export interface Month {
  days: MonthDay[]
  eggs: number
  /** Average over the days that have eggs, rounded. */
  average: number
}

export interface Day {
  day: string
  /** The last count of that day, or null when the hens were not counted. */
  hens: number | null
  eggs: number
  /** When eggs were last saved for that day, or null when they never were. */
  eggsAt: number | null
  /** The counts of that day, first to last. */
  counts: HenRecord[]
}

export interface Actions {
  addEggs(delta: number, day?: string): Promise<void>
  setEggs(day: string, eggs: number): Promise<void>
  /** hens: all of them, byHand included. eggs: seen in this count. */
  saveCount(o: { hens: number; byHand: number; eggs: number }): Promise<void>
  /** For something that was forgotten on an earlier day. */
  addFor(day: string, kind: RecordKind, n: number): Promise<Outcome>
  edit(recordId: string, n: number): Promise<Outcome>
  remove(recordId: string): Promise<Outcome>
}

export interface SyncApi {
  /**
   * local: no account, records stay on this phone.
   * gone: this shed is not in the account any more; syncNow takes it off this phone.
   */
  state: 'local' | 'saved' | 'saving' | 'offline' | 'problem' | 'gone'
  waiting: number
  lastSaved: number | null
  syncNow(): Promise<void>
}

export interface Backup {
  name: string | null
  records: Omit<HenRecord, 'shedId' | 'deleted' | 'rev'>[]
}

/**
 * The data layer exports exactly this from `src/data/index.ts`:
 *   DataProvider            React component around the app
 *   useSession(): SessionApi
 *   useSheds(): ShedsApi
 *   useToday(): Today | undefined          (undefined while loading)
 *   useMonth(year, month0): Month | undefined
 *   useDay(day): Day | undefined
 *   useActions(): Actions                  (always for the current shed)
 *   useSync(): SyncApi
 *   makeBackup(shedId): Promise<{ name: string; blob: Blob }>
 *   readBackup(file: File): Promise<Outcome<Backup>>
 *   bringBack(shedId, backup): Promise<void>
 */
export type DataLayer = never
