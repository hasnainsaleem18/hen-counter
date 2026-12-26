/** The server of docs/contract.md, in memory, for tests. Written from the contract and not from the app's own code. */

interface Wire {
  kind: string
  n: number
  by_hand: number
  day: string
  at: number
}
interface WireRecord extends Wire {
  id: string
  deleted: boolean
  rev: number
}
interface WireChange {
  id: string
  record: string
  action: 'put' | 'delete'
  at: number
  data: Wire | null
}
interface ServerShed {
  id: string
  name: string
  /** The id of the account it belongs to. */
  owner: string
  rev: number
  records: Map<string, WireRecord>
  /** What each applied change made of its record, by the id of the change. */
  applied: Map<string, WireRecord>
  restores: { id: string; rev: number }[]
}
interface Account {
  id: string
  name: string
  email: string
  password: string
}

/** What happens to one call: it never arrives, its answer never arrives, it arrives twice, or the server breaks. */
export type Trouble = 'lost' | 'answer lost' | 'twice' | 'broken' | null

const LIMITS: Record<string, [number, number]> = { count: [0, 100_000], eggs: [-100_000, 100_000] }
const A_DAY = 24 * 3600_000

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
  mail = true
  /** Revs in one answer. */
  page = 500
  /** For a server that is stricter than this phone. */
  refuses: (change: WireChange) => boolean = () => false
  private made = 0

  connect(): Line {
    return new Line(this)
  }

  addAccount(name: string): Account {
    const account = { id: this.newId(), name, email: `${name.toLowerCase()}@example.com`, password: 'password' }
    this.accounts.push(account)
    return account
  }

  /** The database was brought back from a backup of an earlier moment. marked: and then sheds:mark-restored was run. */
  goBackTo(shedId: string, rev: number, { marked = false } = {}): void {
    const shed = this.sheds.get(shedId)!
    shed.rev = rev
    shed.restores = shed.restores.filter((r) => r.rev <= rev)
    if (marked) shed.restores.push({ id: `restore-${(this.made += 1)}`, rev })
    shed.records.clear()
    for (const [change, record] of shed.applied) {
      if (record.rev > rev) shed.applied.delete(change)
      else shed.records.set(record.id, record)
    }
  }

  handle(line: Line, call: string, body: Record<string, unknown>): Response {
    const [method, path] = call.split(' ') as [string, string]
    const [first, shedId, ...rest] = path.split('/').slice(1).map(decodeURIComponent)
    const route = first === 'sheds' && shedId ? [`${method} sheds/:`, ...rest].join('/') : `${method} ${path.slice(1)}`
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
    }
    const me = line.account
    if (!me) return answer(401, { message: 'Unauthenticated.' })
    switch (route) {
      case 'POST logout':
        line.account = null
        return answer(204)
      case 'GET me': {
        const mine = [...this.sheds.values()].filter((s) => s.owner === me.id)
        return answer(200, { user: this.user(me), sheds: mine.map(this.shed) })
      }
      case 'POST sheds':
        return this.createShed(me, body as { id: string; name: string })
    }
    const shed = this.sheds.get(shedId ?? '')
    if (shed?.owner !== me.id) return answer(404, { message: 'Not found.' })
    switch (route) {
      case 'PATCH sheds/:':
        if ((body.name as string).length > 60) return answer(422, { message: 'This name is too long.' })
        shed.name = body.name as string
        return answer(200, { shed: this.shed(shed) })
      case 'POST sheds/:/sync':
        return this.sync(shed, body as { cursor: number; changes: WireChange[] })
    }
    return answer(404, {})
  }

  private newId = (): string => `user-${(this.made += 1)}`
  private user = ({ id, name, email }: Account) => ({ id, name, email })
  private shed = ({ id, name }: ServerShed) => ({ id, name })

  private register(line: Line, { name, email, password }: Record<string, unknown>): Response {
    if (this.accounts.some((a) => a.email === email)) {
      const taken = 'This email already has an account.'
      return answer(422, { message: taken, errors: { email: [taken] } })
    }
    line.account = { id: this.newId(), name: name as string, email: email as string, password: password as string }
    this.accounts.push(line.account)
    return answer(201, { user: this.user(line.account) })
  }

  private createShed(me: Account, { id, name }: { id: string; name: string }): Response {
    const there = this.sheds.get(id)
    if (there) return there.owner === me.id ? answer(200, { shed: this.shed(there) }) : answer(404, {})
    const shed: ServerShed = { id, name, owner: me.id, rev: 0, records: new Map(), applied: new Map(), restores: [] }
    this.sheds.set(id, shed)
    return answer(201, { shed: this.shed(shed) })
  }

  private sync(shed: ServerShed, { cursor, changes }: { cursor: number; changes: WireChange[] }) {
    if (changes.length > 200) return answer(422, { message: 'Too many changes.' })
    const applied: string[] = []
    const refused: { id: string; reason: string }[] = []
    for (const change of changes) {
      const reason = shed.applied.has(change.id) ? null : this.apply(shed, change)
      if (reason) refused.push({ id: change.id, reason })
      else applied.push(change.id)
    }
    const from = cursor > shed.rev ? 0 : cursor
    const last = Math.min(shed.rev, from + this.page)
    const records = [...shed.records.values()].filter((r) => r.rev > from && r.rev <= last)
    return answer(200, { applied, refused, records, cursor: last, more: last < shed.rev, restores: [...shed.restores] })
  }

  private apply(shed: ServerShed, change: WireChange): string | null {
    const old = shed.records.get(change.record)
    const { data } = change
    if (change.action === 'delete' && !old) return 'unknown_record'
    if (change.at > Date.now() + A_DAY || this.refuses(change)) return 'invalid'
    if (data && !this.isValid(data, old)) return 'invalid'
    shed.rev += 1
    const record = { ...(data ?? old!), id: change.record, deleted: !data, rev: shed.rev }
    shed.records.set(change.record, record)
    shed.applied.set(change.id, record)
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
