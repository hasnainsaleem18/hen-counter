import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ApiError } from '@/data/api'
import { Readable } from '@/data/errors'
import { CounterError } from '@/counter/types'
import { report, startAlerts } from './index.ts'

const sent: string[] = []
const settled = () => new Promise((resolve) => setTimeout(resolve, 50))

beforeEach(async () => {
  sent.length = 0
  vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
    sent.push(typeof init.body === 'string' ? init.body : new TextDecoder().decode(init.body as Uint8Array))
    return new Response('{}')
  })
  startAlerts('https://key@sentry.example.com/1')
  await vi.dynamicImportSettled()
})
afterEach(() => {
  vi.unstubAllGlobals()
  history.replaceState(null, '', '/')
})

it('tells what broke and where, and nothing about the person', async () => {
  history.replaceState(null, '', '/reset?token=hidden&email=sara%40example.com')
  document.cookie = 'XSRF-TOKEN=cookie-secret'
  report(new TypeError('Cannot send to sara@example.com', { cause: new Error('No answer for ali%40example.com') }))
  await vi.waitFor(() => expect(sent).toHaveLength(1))

  expect(sent[0]).toContain('TypeError')
  expect(sent[0]).toContain('Cannot send to [email]')
  expect(sent[0]).toContain('No answer for [email]')
  expect(sent[0]).toContain('/reset"')
  expect(sent[0]).toContain('"infer_ip":"never"')
  expect(sent[0]).not.toMatch(/hidden|sara|ali%40|cookie-secret|breadcrumbs|"user"/)
})

it('hears about problems that nobody caught', async () => {
  window.dispatchEvent(new ErrorEvent('error', { error: new RangeError('Too long') }))
  await vi.waitFor(() => expect(sent.join()).toContain('Too long'))
})

it('tells the same problem only once', async () => {
  for (let i = 0; i < 5; i++) report(new ApiError('server'))
  await vi.waitFor(() => expect(sent).toHaveLength(1))
  await settled()
  expect(sent).toHaveLength(1)
})

it.each([
  new ApiError('offline'),
  new ApiError('signed-out'),
  new ApiError('refused', 'This email already has an account.'),
  new Readable('The phone could not save this.'),
  new CounterError('camera-blocked'),
  new DOMException('Stopped', 'AbortError'),
])('says nothing about what a person can cause or solve: %s', async (ordinary) => {
  report(ordinary)
  await settled()
  expect(sent).toEqual([])
})

it('does not blame the model when there is no internet', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  report(new CounterError('model-did-not-load', { cause: new Error('Failed to fetch') }))
  await settled()
  expect(sent).toEqual([])
})
