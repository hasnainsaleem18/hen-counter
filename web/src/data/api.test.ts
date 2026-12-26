import { describe, expect, it } from 'vitest'
import { type ApiError, createApi } from './api.ts'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const nothing = () => new Response(null, { status: 204 })

const TOKEN = 'other=1; XSRF-TOKEN=abc%3D; more=2'

interface Asked {
  call: string
  headers: Record<string, string>
  body: unknown
}

/** Gives these answers one after the other and keeps what was asked. */
function server(answers: (Response | Error)[], cookies = () => TOKEN) {
  const asked: Asked[] = []
  const fetch = async (url: string, init: RequestInit): Promise<Response> => {
    asked.push({
      call: `${init.method} ${url}`,
      headers: init.headers as Record<string, string>,
      body: init.body ? JSON.parse(init.body as string) : undefined,
    })
    const answer = answers.shift()
    if (!answer || answer instanceof Error) throw answer ?? new Error('one call too many')
    return answer
  }
  return { asked, api: createApi({ fetch: fetch as typeof globalThis.fetch, cookies }) }
}

const failure = (work: Promise<unknown>): Promise<ApiError> =>
  work.then(
    () => Promise.reject(new Error('should have failed')),
    (e) => e,
  )

const user = { id: 'u1', name: 'Sara', email: 'sara@example.com' }

describe('signing the calls', () => {
  it('sends the token of the cookie', async () => {
    const { api, asked } = server([json(200, { user })])
    expect(await api.login('sara@example.com', 'secret')).toEqual(user)
    expect(asked).toMatchObject([
      {
        call: 'POST /api/login',
        headers: { 'X-XSRF-TOKEN': 'abc=', Accept: 'application/json', 'Content-Type': 'application/json' },
        body: { email: 'sara@example.com', password: 'secret' },
      },
    ])
  })

  it('gets the cookie first when there is none, but not for reading', async () => {
    let jar = ''
    const { api, asked } = server([json(200, { mail: true }), nothing(), json(201, { user })], () => jar)
    expect(await api.canSendMail()).toBe(true)
    expect(asked.map((a) => a.call)).toEqual(['GET /api/config'])
    const signingUp = api.register('Sara', 'sara@example.com', 'secret')
    jar = TOKEN
    await signingUp
    expect(asked.map((a) => a.call).slice(1)).toEqual(['GET /api/sanctum/csrf-cookie', 'POST /api/register'])
  })

  it('gets a new token once when the old one is too old', async () => {
    const { api, asked } = server([json(419, {}), nothing(), json(200, { user })])
    expect(await api.login('sara@example.com', 'secret')).toEqual(user)
    expect(asked.map((a) => a.call)).toEqual(['POST /api/login', 'GET /api/sanctum/csrf-cookie', 'POST /api/login'])
  })
})

describe('what can go wrong', () => {
  const said = async (answer: Response | Error) => {
    const e = await failure(server([answer]).api.me())
    return [e.reason, e.message]
  }

  it('has a reason for the code and words for the person', async () => {
    expect(await said(new TypeError('Failed to fetch'))).toEqual([
      'offline',
      'No internet. Try again when you are connected.',
    ])
    expect(await said(new Error('timed out'))).toContain('offline')
    expect(await said(json(401, { message: 'Unauthenticated.' }))).toEqual(['signed-out', 'Sign in to go on.'])
    expect(await said(json(403, {}))).toEqual(['refused', 'You are not allowed to do this.'])
    expect(await said(json(404, {}))).toEqual(['not-found', 'This does not exist any more.'])
    expect(await said(json(429, {}))).toEqual(['busy', 'Too many tries. Wait a minute and try again.'])
    expect(await said(json(500, { message: 'SQLSTATE' }))).toEqual([
      'server',
      'The server has a problem. Try again in a minute.',
    ])
  })

  it('shows the words of the server for wrong input, with each field', async () => {
    const wrong = json(422, {
      message: 'The email has already been taken. (and 1 more error)',
      errors: { email: ['The email has already been taken.', 'Second.'], password: ['Use 8 letters or more.'] },
    })
    expect(await failure(server([wrong]).api.register('a', 'b', 'c'))).toMatchObject({
      reason: 'refused',
      message: 'The email has already been taken.',
      fields: { email: 'The email has already been taken.', password: 'Use 8 letters or more.' },
    })
    expect(await failure(server([json(422, { message: 'Wrong.' })]).api.login('a', 'b'))).toMatchObject({
      message: 'Wrong.',
    })
    expect(await said(json(403, { message: 'Only the owner can do this.' }))).toEqual([
      'refused',
      'Only the owner can do this.',
    ])
  })

  it('does not take a page of the Wi-Fi network or of a broken server for an answer', async () => {
    const page = (status: number) => new Response('<html>', { status, headers: { 'content-type': 'text/html' } })
    expect(await said(page(200))).toContain('offline')
    expect(await said(page(404))).toContain('server')
    expect(await said(json(200, { hello: 1 }))).toContain('server')
  })
})

describe('the calls', () => {
  const shed = { id: 's1', name: 'Home shed', role: 'owner', people: 2 }

  it('read and write what the contract says', async () => {
    const { api, asked } = server([
      json(200, { user, sheds: [shed] }),
      json(201, { shed }),
      json(200, { shed }),
      json(200, { people: [{ id: 'u1', name: 'Sara', role: 'owner' }] }),
      nothing(),
      nothing(),
      json(201, { token: 'abc', expires_at: 1798884000000 }),
      json(200, { shed: 'Home shed', from: 'Sara', role: 'viewer' }),
      json(200, { shed }),
    ])
    expect(await api.me()).toEqual({ user, sheds: [shed] })
    expect(await api.createShed('s1', 'Home shed')).toEqual(shed)
    expect(await api.renameShed('s1', 'New')).toEqual(shed)
    expect(await api.people('s1')).toEqual([{ id: 'u1', name: 'Sara', role: 'owner' }])
    await api.setRole('s1', 'u2', 'viewer')
    await api.removePerson('s1', 'u2')
    expect(await api.invite('s1', 'viewer')).toEqual({ token: 'abc', expiresAt: 1798884000000 })
    expect(await api.lookUpInvite('a/b')).toEqual({ shed: 'Home shed', from: 'Sara', role: 'viewer' })
    expect(await api.acceptInvite('abc')).toEqual(shed)
    expect(asked.map((a) => a.call)).toEqual([
      'GET /api/me',
      'POST /api/sheds',
      'PATCH /api/sheds/s1',
      'GET /api/sheds/s1/people',
      'PATCH /api/sheds/s1/people/u2',
      'DELETE /api/sheds/s1/people/u2',
      'POST /api/sheds/s1/invites',
      'GET /api/invites/a%2Fb',
      'POST /api/invites/abc/accept',
    ])
  })

  it('translate changes, records and log lines', async () => {
    const eggs = { kind: 'eggs', n: 2, by_hand: 0, day: '2026-12-26', at: 5 }
    const who = { by: 'u1', by_name: 'Sara' }
    const { api, asked } = server([
      json(200, {
        applied: ['c1'],
        refused: [{ id: 'c2', reason: 'invalid' }],
        records: [{ id: 'r1', ...eggs, ...who, deleted: false, rev: 7 }],
        log: [
          { id: 'c1', record: 'r1', action: 'add', before: null, after: eggs, undoes: null, ...who, at: 6, rev: 7 },
        ],
        cursor: 7,
        more: false,
      }),
    ])
    const data = { kind: 'eggs' as const, n: 2, byHand: 0, day: '2026-12-26', at: 5 }
    const answer = await api.sync('s1', 3, [
      { id: 'c1', recordId: 'r1', at: 6, undoes: null, data },
      { id: 'c2', recordId: 'r2', at: 6, undoes: 'c1', data: null },
    ])
    expect(asked[0]!.body).toEqual({
      cursor: 3,
      changes: [
        { id: 'c1', record: 'r1', action: 'put', at: 6, undoes: null, data: eggs },
        { id: 'c2', record: 'r2', action: 'delete', at: 6, undoes: 'c1', data: null },
      ],
    })
    const by = { by: 'u1', byName: 'Sara' }
    expect(answer).toEqual({
      applied: ['c1'],
      refused: ['c2'],
      records: [{ id: 'r1', shedId: 's1', ...data, ...by, deleted: false, rev: 7 }],
      log: [
        {
          id: 'c1',
          shedId: 's1',
          recordId: 'r1',
          action: 'add',
          before: null,
          after: data,
          undoes: null,
          ...by,
          at: 6,
          rev: 7,
        },
      ],
      cursor: 7,
      more: false,
    })
  })
})
