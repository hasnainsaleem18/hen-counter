import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { checkStopped, countDown, follow, orStopped, sleep, until } from './wait.ts'

const aborted = (reason?: unknown) => {
  const c = new AbortController()
  c.abort(reason)
  return c.signal
}

describe('stopping', () => {
  it('always gives an AbortError, and keeps a reason that says more', async () => {
    expect(() => checkStopped(aborted())).toThrow(expect.objectContaining({ name: 'AbortError' }))
    expect(() => checkStopped(aborted('some text'))).toThrow(expect.objectContaining({ name: 'AbortError' }))
    const why = new DOMException('The page was hidden', 'AbortError')
    expect(() => checkStopped(aborted(why))).toThrow(why)
    expect(() => checkStopped(new AbortController().signal)).not.toThrow()
  })

  it('does not wait for work that never ends', async () => {
    const stop = new AbortController()
    const waiting = orStopped(new Promise(() => {}), stop.signal)
    stop.abort()
    await expect(waiting).rejects.toMatchObject({ name: 'AbortError' })
    await expect(orStopped(new Promise(() => {}), aborted())).rejects.toMatchObject({ name: 'AbortError' })
    await expect(orStopped(Promise.resolve(5), new AbortController().signal)).resolves.toBe(5)
  })

  it('ends a sleep at once', async () => {
    const stop = new AbortController()
    const began = performance.now()
    const sleeping = sleep(10_000, stop.signal)
    stop.abort()
    await expect(sleeping).rejects.toMatchObject({ name: 'AbortError' })
    expect(performance.now() - began).toBeLessThan(1000)
  })
})

it('waits until something is true, but not for ever', async () => {
  const { signal } = new AbortController()
  let looks = 0
  await expect(until(() => ++looks > 3, 5000, signal, 1)).resolves.toBe(true)
  await expect(until(() => false, 20, signal, 1)).resolves.toBe(false)
})

it('follows another signal and can be stopped alone', () => {
  const parent = new AbortController()
  const remove = vi.spyOn(parent.signal, 'removeEventListener')
  const first = follow(parent.signal)
  const second = follow(parent.signal)
  first.stop(new DOMException('Only this one', 'AbortError'))
  expect(first.signal.aborted).toBe(true)
  expect(second.signal.aborted).toBe(false)
  parent.abort()
  expect(second.signal.aborted).toBe(true)
  second.done()
  expect(remove).toHaveBeenCalled()
  expect(follow(parent.signal).signal.aborted).toBe(true)
})

describe('a time limit', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('calls once when the time is over, and not when it was stopped', () => {
    const late = vi.fn()
    countDown(3000, late)
    vi.advanceTimersByTime(2900)
    expect(late).not.toHaveBeenCalled()
    vi.advanceTimersByTime(60_000)
    expect(late).toHaveBeenCalledOnce()

    const never = vi.fn()
    countDown(3000, never)()
    vi.advanceTimersByTime(60_000)
    expect(never).not.toHaveBeenCalled()
  })

  it('does not count the time that the phone was locked', () => {
    const late = vi.fn()
    countDown(3000, late)
    vi.advanceTimersByTime(1000)
    vi.setSystemTime(Date.now() + 3_600_000)
    vi.advanceTimersByTime(1000)
    expect(late).not.toHaveBeenCalled()
  })
})
