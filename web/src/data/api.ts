/** The calls of docs/contract.md. Turns the names on the wire into the names of the app, and failures into ApiError. */
import type { Restore, Waiting } from './db.ts'
import { Readable } from './errors.ts'
import type { HenRecord, RecordKind, Shed, Snapshot, User } from './types.ts'

const LONGEST_WAIT = 30_000

/**
 * offline: no answer came. signed-out: the session is over. refused: the server understood and said no.
 * busy: too many calls. server: it broke, or it answered something else than the contract says.
 */
export type Reason = 'offline' | 'signed-out' | 'refused' | 'not-found' | 'busy' | 'server'

const WORDS: Record<Reason, string> = {
  offline: 'No internet. Try again when you are connected.',
  'signed-out': 'Sign in to go on.',
  refused: 'The server did not accept this.',
  'not-found': 'This does not exist any more.',
  busy: 'Too many tries. Wait a minute and try again.',
  server: 'The server has a problem. Try again in a minute.',
}

export class ApiError extends Readable {
  constructor(
    readonly reason: Reason,
    message: string = WORDS[reason],
    fields?: Record<string, string>,
    options?: ErrorOptions,
  ) {
    super(message, fields, options)
    this.name = 'ApiError'
  }
}

interface WireSnapshot {
  kind: RecordKind
  n: number
  by_hand: number
  day: string
  at: number
}

interface WireRecord extends WireSnapshot {
  id: string
  deleted: boolean
  rev: number
}

interface WireSync {
  applied: string[]
  refused: { id: string; reason: string }[]
  records: WireRecord[]
  cursor: number
  more: boolean
  /** A server from before this field does not send it. */
  restores?: Restore[]
}

export type SharedShed = Omit<Shed, 'shared'>

export type Change = Pick<Waiting, 'id' | 'recordId' | 'data' | 'at'>

export interface SyncAnswer {
  applied: string[]
  refused: string[]
  records: HenRecord[]
  cursor: number
  more: boolean
  /** Every time the database was brought back from a backup, oldest first. */
  restores: Restore[]
}

export interface Api {
  canSendMail(): Promise<boolean>
  register(name: string, email: string, password: string): Promise<User>
  login(email: string, password: string): Promise<User>
  logout(): Promise<void>
  forgotPassword(email: string): Promise<void>
  resetPassword(token: string, email: string, password: string): Promise<void>
  me(): Promise<{ user: User; sheds: SharedShed[] }>
  createShed(id: string, name: string): Promise<SharedShed>
  renameShed(id: string, name: string): Promise<SharedShed>
  sync(shedId: string, cursor: number, changes: Change[]): Promise<SyncAnswer>
}

const toWire = ({ byHand, ...rest }: Snapshot): WireSnapshot => ({ ...rest, by_hand: byHand })

const fromWire = ({ kind, n, by_hand, day, at }: WireSnapshot): Snapshot => ({ kind, n, byHand: by_hand, day, at })

const changeToWire = ({ id, recordId, data, at }: Change) => ({
  id,
  record: recordId,
  action: data ? 'put' : 'delete',
  at,
  data: data && toWire(data),
})

const recordFromWire = (shedId: string, r: WireRecord): HenRecord => ({
  id: r.id,
  shedId,
  ...fromWire(r),
  deleted: r.deleted,
  rev: r.rev,
})

function xsrfToken(cookies: string): string | null {
  const value = /(?:^|;\s*)XSRF-TOKEN=([^;]*)/.exec(cookies)?.[1]
  return value ? decodeURIComponent(value) : null
}

/** The server says why: in general, or with the first message of every field. */
function refusal(body: { message?: string; errors?: Record<string, string[]> }): ApiError {
  const fields = Object.fromEntries(
    Object.entries(body.errors ?? {}).flatMap(([field, messages]) => (messages[0] ? [[field, messages[0]]] : [])),
  )
  const first = Object.values(fields)[0]
  return first ? new ApiError('refused', first, fields) : new ApiError('refused', body.message)
}

export function createApi({
  fetch: send = (url: string, init: RequestInit) => globalThis.fetch(url, init),
  cookies = () => document.cookie,
}: { fetch?: (url: string, init: RequestInit) => Promise<Response>; cookies?: () => string } = {}): Api {
  async function request(method: string, path: string, body?: unknown): Promise<Response> {
    const token = method === 'GET' ? null : xsrfToken(cookies())
    try {
      return await send(`/api${path}`, {
        method,
        headers: {
          Accept: 'application/json',
          ...(body !== undefined && { 'Content-Type': 'application/json' }),
          ...(token && { 'X-XSRF-TOKEN': token }),
        },
        ...(body !== undefined && { body: JSON.stringify(body) }),
        credentials: 'same-origin',
        cache: 'no-store',
        signal: AbortSignal.timeout(LONGEST_WAIT),
      })
    } catch (cause) {
      throw new ApiError('offline', undefined, undefined, { cause })
    }
  }

  const getToken = () => request('GET', '/sanctum/csrf-cookie')

  /** The body of a good answer. Everything else is thrown. */
  async function read(answer: Response): Promise<unknown> {
    if (answer.status === 204) return null
    const isJson = answer.headers.get('content-type')?.includes('json') ?? false
    if (answer.status === 401) throw new ApiError('signed-out')
    if (answer.status === 429) throw new ApiError('busy')
    if (answer.status >= 500) throw new ApiError('server')
    if (!isJson) throw new ApiError(answer.ok ? 'offline' : 'server')
    const body: unknown = await answer.json().catch((cause: unknown) => {
      throw new ApiError('offline', undefined, undefined, { cause })
    })
    if (answer.ok) return body
    if (answer.status === 404) throw new ApiError('not-found')
    if (answer.status === 422) throw refusal(body as Parameters<typeof refusal>[0])
    throw new ApiError('server')
  }

  async function call(method: string, path: string, body?: unknown): Promise<unknown> {
    if (method !== 'GET' && !xsrfToken(cookies())) await getToken()
    const answer = await request(method, path, body)
    if (answer.status !== 419) return read(answer)
    await getToken()
    return read(await request(method, path, body))
  }

  /** Calls, and checks that the answer has these fields. */
  async function ask<T>(fields: (keyof T)[], method: string, path: string, body?: unknown): Promise<T> {
    const answer = (await call(method, path, body)) as T | null
    if (fields.some((field) => answer?.[field] === undefined)) throw new ApiError('server')
    return answer as T
  }

  const askShed = async (method: string, path: string, body?: unknown): Promise<SharedShed> => {
    const { id, name } = (await ask<{ shed: SharedShed }>(['shed'], method, path, body)).shed
    return { id, name }
  }

  const shedPath = (id: string) => `/sheds/${encodeURIComponent(id)}`

  return {
    canSendMail: async () => (await ask<{ mail: boolean }>(['mail'], 'GET', '/config')).mail,
    register: async (name, email, password) =>
      (await ask<{ user: User }>(['user'], 'POST', '/register', { name, email, password })).user,
    login: async (email, password) => (await ask<{ user: User }>(['user'], 'POST', '/login', { email, password })).user,
    logout: async () => void (await call('POST', '/logout')),
    forgotPassword: async (email) => void (await call('POST', '/forgot-password', { email })),
    resetPassword: async (token, email, password) =>
      void (await call('POST', '/reset-password', { token, email, password })),
    me: () => ask(['user', 'sheds'], 'GET', '/me'),
    createShed: (id, name) => askShed('POST', '/sheds', { id, name }),
    renameShed: (id, name) => askShed('PATCH', shedPath(id), { name }),
    sync: async (shedId, cursor, changes) => {
      const answer = await ask<WireSync>(
        ['applied', 'refused', 'records', 'cursor', 'more'],
        'POST',
        `${shedPath(shedId)}/sync`,
        { cursor, changes: changes.map(changeToWire) },
      )
      return {
        applied: answer.applied,
        refused: answer.refused.map((r) => r.id),
        records: answer.records.map((r) => recordFromWire(shedId, r)),
        cursor: answer.cursor,
        more: answer.more,
        restores: answer.restores ?? [],
      }
    },
  }
}
