/** The server of docs/contract.md, in memory, for tests. Written from the contract and not from the app's own code. */
import type { Role } from '../types.ts'

interface Wire {
  kind: string
  n: number
  by_hand: number
  day: string
  at: number
}
interface WireRecord extends Wire {
  id: string
  by: string
  by_name: string
  deleted: boolean
  rev: number
}
interface WireChange {
  id: string
  record: string
  action: 'put' | 'delete'
  at: number
  undoes: string | null
  data: Wire | null
}
interface WireLine {
  id: string
  record: string
  action: 'add' | 'edit' | 'delete'
  before: Wire | null
  after: Wire | null
  undoes: string | null
  by: string
  by_name: string
  at: number
  rev: number
}
interface ServerShed {
  id: string
  name: string
  rev: number
  roles: Map<string, Role>
  records: Map<string, WireRecord>
  log: WireLine[]
  seen: Set<string>
}
interface Account {
  id: string
  name: string
  email: string
  password: string
}

/** What happens to one call: it never arrives, its answer never arrives, it arrives twice, or the server breaks. */
export type Trouble = 'lost' | 'answer lost' | 'twice' | 'broken' | null

const LIMITS: Record<string, [number, number]> = {
  start: [0, 100_000],
  new: [1, 100_000],
  died: [1, 100_000],
  count: [0, 100_000],
  found: [1, 100_000],
  eggs: [-100_000, 100_000],
}
const A_DAY = 24 * 3600_000

const wire = ({ kind, n, by_hand, day, at }: Wire): Wire => ({ kind, n, by_hand, day, at })
const answer = (status: number, body?: unknown): Response =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })

/** One phone's way to the server, with its own session. */
export class Line {
  account: Account | null = null
  /** Every call that reached the server, such as "POST /sheds/1/sync". */
  readonly calls: string[] = []
  offline = false
  trouble: (call: string) => Trouble = () => null
  /** Runs before the server answers, for example to wait or to change something at that moment. */
  meanwhile: (call: string) => void | Promise<void> = () => undefined

  constructor(private readonly server: FakeServer) {}

  readonly cookies = (): string => 'XSRF-TOKEN=token'

  readonly fetch = async (url: string, init: RequestInit): Promise<Response> => {
    const call = `${init.method} ${url.replace(/^\/api/, '')}`
    const trouble = this.trouble(call)
    if (this.offline || trouble === 'lost') throw new TypeError('Failed to fetch')
    this.calls.push(call)
    if (trouble === 'broken') return answer(500, { message: 'broken' })
    const body = init.body ? JSON.parse(init.body as string) : {}
    if (trouble === 'twice') this.server.handle(this, call, body)
    const result = this.server.handle(this, call, body)
    await this.meanwhile(call)
    if (this.offline || trouble === 'answer lost') throw new TypeError('Load failed')
    return result
  }
}

export class FakeServer {
  readonly accounts: Account[] = []
  readonly sheds = new Map<string, ServerShed>()
  readonly invites = new Map<string, { shedId: string; from: string; role: Role; used: boolean }>()
  mail = true
  /** Revs in one answer. */
  page = 500
  private made = 0

  connect(): Line {
    return new Line(this)
  }

  addAccount(name: string): Account {
    const account = { id: this.id('user'), name, email: `${name.toLowerCase()}@example.com`, password: 'password' }
    this.accounts.push(account)
    return account
  }

  addPerson(shedId: string, account: Account, role: Role): void {
    this.sheds.get(shedId)!.roles.set(account.id, role)
  }

  /** The database was brought back from a backup of an earlier moment. */
  goBackTo(shedId: string, rev: number): void {
    const shed = this.sheds.get(shedId)!
    shed.rev = rev
    shed.log = shed.log.filter((l) => l.rev <= rev)
    shed.seen = new Set(shed.log.map((l) => l.id))
    shed.records.clear()
    for (const { record: id, before, after, by, by_name, rev: r } of shed.log) {
      shed.records.set(id, { ...(after ?? before!), id, deleted: !after, by, by_name, rev: r })
    }
  }

  handle(line: Line, call: string, body: Record<string, unknown>): Response {
    const [method, path] = call.split(' ') as [string, string]
    const parts = path.split('/').slice(1).map(decodeURIComponent)
    const route = `${method} ${parts.map((p, i) => (i % 2 && (parts[0] === 'sheds' || parts[0] === 'invites') ? ':' : p)).join('/')}`
    switch (route) {
      case 'GET sanctum/csrf-cookie':
        return answer(204)
      case 'GET config':
        return answer(200, { mail: this.mail })
      case 'POST register':
        return this.register(line, body)
      case 'POST login':
        line.account = this.accounts.find((a) => a.email === body.email && a.password === body.password) ?? null
        if (line.account) return answer(200, { user: this.user(line.account) })
        return answer(422, {
          message: 'Email or password is wrong.',
          errors: { email: ['Email or password is wrong.'] },
        })
      case 'POST forgot-password':
        return answer(200, {})
      case 'POST reset-password':
        return body.token === 'good' ? answer(200, {}) : answer(422, { message: 'This link is too old.' })
      case 'GET invites/:':
        return this.showInvite(parts[1]!)
    }
    const me = line.account
    if (!me) return answer(401, { message: 'Unauthenticated.' })
    switch (route) {
      case 'POST logout':
        line.account = null
        return answer(204)
      case 'GET me':
        return answer(200, { user: this.user(me), sheds: this.shedsOf(me).map((s) => this.shed(s, me)) })
      case 'POST sheds':
        return this.createShed(me, body as { id: string; name: string })
      case 'POST invites/:/accept':
        return this.accept(me, parts[1]!)
    }
    const shed = this.sheds.get(parts[1] ?? '')
    const role = shed?.roles.get(me.id)
    if (parts[0] !== 'sheds' || !shed || !role) return answer(404, { message: 'Not found.' })
    switch (route) {
      case 'PATCH sheds/:':
        if (role === 'viewer') return answer(403, {})
        shed.name = body.name as string
        return answer(200, { shed: this.shed(shed, me) })
      case 'POST sheds/:/sync':
        return this.sync(shed, me, role, body as { cursor: number; changes: WireChange[] })
      case 'GET sheds/:/people':
        return answer(200, {
          people: [...shed.roles].map(([id, r]) => ({
            id,
            name: this.accounts.find((a) => a.id === id)!.name,
            role: r,
          })),
        })
      case 'POST sheds/:/invites': {
        if (role !== 'owner') return answer(403, {})
        const token = this.id('token')
        this.invites.set(token, { shedId: shed.id, from: me.name, role: body.role as Role, used: false })
        return answer(201, { token, expires_at: Date.now() + 7 * A_DAY })
      }
      case 'PATCH sheds/:/people/:':
        if (role !== 'owner' || parts[3] === me.id) return answer(403, {})
        shed.roles.set(parts[3]!, body.role as Role)
        return answer(200, {})
      case 'DELETE sheds/:/people/:':
        if (role === 'owner' ? parts[3] === me.id : parts[3] !== me.id) return answer(403, {})
        shed.roles.delete(parts[3]!)
        return answer(204)
    }
    return answer(404, {})
  }

  private id = (kind: string): string => `${kind}-${(this.made += 1)}`
  private user = ({ id, name, email }: Account) => ({ id, name, email })
  private shed = (s: ServerShed, me: Account) => ({
    id: s.id,
    name: s.name,
    role: s.roles.get(me.id),
    people: s.roles.size,
  })
  private shedsOf = (me: Account) => [...this.sheds.values()].filter((s) => s.roles.has(me.id))

  private register(line: Line, { name, email, password }: Record<string, unknown>): Response {
    if (this.accounts.some((a) => a.email === email)) {
      const taken = 'This email already has an account.'
      return answer(422, { message: taken, errors: { email: [taken] } })
    }
    line.account = { id: this.id('user'), name: name as string, email: email as string, password: password as string }
    this.accounts.push(line.account)
    return answer(201, { user: this.user(line.account) })
  }

  private createShed(me: Account, { id, name }: { id: string; name: string }): Response {
    const there = this.sheds.get(id)
    if (there) return there.roles.get(me.id) === 'owner' ? answer(200, { shed: this.shed(there, me) }) : answer(422, {})
    const roles = new Map<string, Role>([[me.id, 'owner']])
    const shed: ServerShed = { id, name, rev: 0, roles, records: new Map(), log: [], seen: new Set() }
    this.sheds.set(id, shed)
    return answer(201, { shed: this.shed(shed, me) })
  }

  private showInvite(token: string): Response {
    const invite = this.invites.get(token)
    if (!invite || invite.used) return answer(404, {})
    return answer(200, { shed: this.sheds.get(invite.shedId)!.name, from: invite.from, role: invite.role })
  }

  private accept(me: Account, token: string): Response {
    const invite = this.invites.get(token)
    if (!invite || invite.used) return answer(404, {})
    const shed = this.sheds.get(invite.shedId)!
    if (!shed.roles.has(me.id)) {
      shed.roles.set(me.id, invite.role)
      invite.used = true
    }
    return answer(200, { shed: this.shed(shed, me) })
  }

  private sync(
    shed: ServerShed,
    me: Account,
    role: Role,
    { cursor, changes }: { cursor: number; changes: WireChange[] },
  ) {
    if (changes.length > 200) return answer(422, { message: 'Too many changes.' })
    const applied: string[] = []
    const refused: { id: string; reason: string }[] = []
    for (const change of changes) {
      const reason = shed.seen.has(change.id) ? null : this.apply(shed, me, role, change)
      if (reason) refused.push({ id: change.id, reason })
      else applied.push(change.id)
    }
    const from = cursor > shed.rev ? 0 : cursor
    const last = Math.min(shed.rev, from + this.page)
    const fresh = <T extends { rev: number }>(list: Iterable<T>) =>
      [...list].filter((r) => r.rev > from && r.rev <= last)
    return answer(200, {
      applied,
      refused,
      records: fresh(shed.records.values()),
      log: fresh(shed.log),
      cursor: last,
      more: last < shed.rev,
    })
  }

  private apply(shed: ServerShed, me: Account, role: Role, change: WireChange): string | null {
    if (role === 'viewer') return 'not_allowed'
    const old = shed.records.get(change.record)
    const { data } = change
    if (change.action === 'delete' && !old) return 'unknown_record'
    if (change.at > Date.now() + A_DAY) return 'invalid'
    if (data && !this.isValid(data, old)) return 'invalid'
    const before = old && (!data || !old.deleted) ? wire(old) : null
    shed.rev += 1
    shed.seen.add(change.id)
    const stamp = { by: me.id, by_name: me.name, rev: shed.rev }
    shed.records.set(change.record, { ...(data ?? old!), id: change.record, deleted: !data, ...stamp })
    const action = data ? (before ? 'edit' : 'add') : 'delete'
    shed.log.push({
      id: change.id,
      record: change.record,
      action,
      before,
      after: data,
      undoes: change.undoes,
      at: change.at,
      ...stamp,
    })
    return null
  }

  private isValid(data: Wire, old: WireRecord | undefined): boolean {
    const [least, most] = LIMITS[data.kind] ?? [1, 0]
    return (
      Number.isInteger(data.n) &&
      data.n >= least &&
      data.n <= most &&
      data.by_hand >= 0 &&
      data.by_hand <= (data.kind === 'count' ? data.n : 0) &&
      /^\d{4}-\d\d-\d\d$/.test(data.day) &&
      data.at <= Date.now() + A_DAY &&
      (!old || old.kind === data.kind)
    )
  }
}
