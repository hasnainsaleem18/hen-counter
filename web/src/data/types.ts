/** What the screens may use from the data layer. See docs/contract.md for the rules behind it. */

export type Role = 'owner' | 'editor' | 'viewer'
export type RecordKind = 'start' | 'new' | 'died' | 'count' | 'found' | 'eggs'

export interface User {
  id: string
  name: string
  email: string
}

export interface Shed {
  id: string
  name: string
  role: Role
  /** How many people can open it. */
  people: number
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
  by: string | null
  byName: string | null
  deleted: boolean
  rev: number
}

export type Snapshot = Pick<HenRecord, 'kind' | 'n' | 'byHand' | 'day' | 'at'>

export interface LogLine {
  id: string
  shedId: string
  recordId: string
  action: 'add' | 'edit' | 'delete'
  before: Snapshot | null
  after: Snapshot | null
  undoes: string | null
  by: string | null
  byName: string | null
  at: number
  rev: number
}

/** Every call that can go wrong for a reason a person should read returns this. */
export type Outcome<T = undefined> = { ok: true; value: T } | { ok: false; message: string; fields?: Record<string, string> }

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
  /** The person may add and change in the current shed. */
  canEdit: boolean
  choose(id: string): Promise<void>
  /** hens: the starting number, or null when a backup will be brought back into it. */
  create(name: string, hens: number | null): Promise<Shed>
  rename(id: string, name: string): Promise<Outcome>
}

export interface Today {
  day: string
  total: number
  missing: number
  lastCount: { n: number; at: number; byHand: number } | null
  eggs: number
  eggsYesterday: number
  /** The last seven days, today last. */
  week: { day: string; eggs: number }[]
}

export interface MonthDay {
  day: string
  eggs: number
  /** Something was saved that day. */
  any: boolean
  missing: boolean
}

export interface Month {
  days: MonthDay[]
  eggs: number
  /** Average over the days that have eggs, rounded. */
  average: number
  most: { day: string; eggs: number } | null
}

export interface Day {
  day: string
  total: number
  eggs: number
  eggsBy: { name: string | null; at: number } | null
  /** Everything saved that day except eggs, first to last. */
  records: HenRecord[]
  /** Edits, deletes and undos of that day's records, newest first. Plain additions are not in it. */
  changes: LogLine[]
}

export interface Actions {
  addEggs(delta: number, day?: string): Promise<void>
  setEggs(day: string, eggs: number): Promise<void>
  addHens(n: number): Promise<void>
  /** missing: how many of them were among the missing hens. */
  hensDied(n: number, missing?: number): Promise<void>
  foundHens(n: number): Promise<void>
  /** hens: all of them, byHand included. extra: also add this many new hens first. Returns how many are missing. */
  saveCount(o: { hens: number; byHand: number; eggs: number; extra?: number }): Promise<number>
  /** For something that was forgotten on an earlier day. */
  addFor(day: string, kind: 'new' | 'died' | 'eggs' | 'count', n: number): Promise<Outcome>
  edit(recordId: string, n: number): Promise<Outcome>
  remove(recordId: string): Promise<Outcome>
  undo(changeId: string): Promise<Outcome>
  correctTotal(hens: number): Promise<Outcome>
}

export interface SyncApi {
  /** local: no account, records stay on this phone. */
  state: 'local' | 'saved' | 'saving' | 'offline' | 'problem'
  waiting: number
  lastSaved: number | null
  syncNow(): Promise<void>
}

export interface Person {
  id: string
  name: string
  role: Role
  you: boolean
}

export interface PeopleApi {
  loading: boolean
  /** null when it could not be loaded, for example without internet. */
  people: Person[] | null
  invite(role: 'editor' | 'viewer'): Promise<Outcome<{ url: string; expiresAt: number }>>
  setRole(userId: string, role: 'editor' | 'viewer'): Promise<Outcome>
  remove(userId: string): Promise<Outcome>
}

export interface InviteInfo {
  shed: string
  from: string
  role: Role
}

export interface Backup {
  name: string | null
  records: Omit<HenRecord, 'shedId' | 'by' | 'byName' | 'deleted' | 'rev'>[]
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
 *   usePeople(): PeopleApi
 *   lookUpInvite(token): Promise<Outcome<InviteInfo>>
 *   acceptInvite(token): Promise<Outcome<Shed>>
 *   makeBackup(shedId): Promise<{ name: string; blob: Blob }>
 *   readBackup(file: File): Promise<Outcome<Backup>>
 *   bringBack(shedId, backup): Promise<void>
 */
export type DataLayer = never
