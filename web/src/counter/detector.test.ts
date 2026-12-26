import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDetector } from './detector.ts'
import type { Reply, Request } from './messages.ts'

class PretendWorker {
  onmessage: ((event: { data: Reply }) => void) | null = null
  onerror: ((event: { message: string }) => void) | null = null
  readonly asked: Request[] = []
  readonly terminate = vi.fn()
  postMessage(request: Request) {
    this.asked.push(request)
  }
  say(reply: Reply) {
    this.onmessage?.({ data: reply })
  }
}

let workers: PretendWorker[]
/** For each worker: may it use the graphics chip? */
let graphics: boolean[]
const make = (mayUseGraphics: boolean) => {
  const worker = new PretendWorker()
  graphics.push(mayUseGraphics)
  workers.push(worker)
  return worker as unknown as Worker
}
const signal = () => new AbortController().signal
const picture = document.createElement('canvas')
const close = vi.fn()

beforeEach(() => {
  workers = []
  graphics = []
  close.mockClear()
  vi.stubGlobal('createImageBitmap', async () => ({ close }))
})
afterEach(() => vi.unstubAllGlobals())

async function ready() {
  const detector = createDetector(make)
  const preparing = detector.prepare()
  workers[0]!.say({ kind: 'ready' })
  await preparing
  return { detector, worker: workers[0]! }
}
/** Lets everything that is already decided happen. */
const settle = () => new Promise((resolve) => setTimeout(resolve))

describe('getting ready', () => {
  it('starts nothing until it is asked, and then loads once', async () => {
    const detector = createDetector(make)
    expect(workers).toHaveLength(0)
    const first = vi.fn()
    const a = detector.prepare(first)
    const worker = workers[0]!
    worker.say({ kind: 'loading', done: 10, total: 50 })
    // Somebody who asks later hears at once how far it is.
    const second = vi.fn()
    const b = detector.prepare(second)
    expect(second).toHaveBeenCalledExactlyOnceWith(10, 50)
    worker.say({ kind: 'loading', done: 50, total: 50 })
    worker.say({ kind: 'ready' })
    await Promise.all([a, b, detector.prepare()])
    expect(workers).toHaveLength(1)
    expect(first.mock.calls).toEqual([
      [10, 50],
      [50, 50],
    ])
  })

  it('says that the model did not load, and tries again when asked again', async () => {
    const detector = createDetector(make)
    const failed = detector.prepare()
    workers[0]!.say({ kind: 'no-model', reason: 'No internet' })
    await expect(failed).rejects.toMatchObject({ problem: 'model-did-not-load', cause: new Error('No internet') })
    expect(workers[0]!.terminate).toHaveBeenCalled()

    const again = detector.prepare()
    workers[1]!.say({ kind: 'ready' })
    await expect(again).resolves.toBeUndefined()
  })

  it('also when the worker itself cannot start', async () => {
    const detector = createDetector(() => {
      throw new Error('No workers here')
    })
    await expect(detector.prepare()).rejects.toMatchObject({ problem: 'model-did-not-load' })
  })
})

describe('asking', () => {
  it('gives each one its own answer', async () => {
    const { detector, worker } = await ready()
    const a = detector.find(picture, { size: 960 }, signal())
    const b = detector.group([], signal())
    await settle()
    const [find, group] = [worker.asked.find((r) => r.kind === 'find')!, worker.asked.find((r) => r.kind === 'group')!]
    worker.say({ kind: 'answer', id: group.id, answer: { hens: [], eggs: [] } })
    worker.say({ kind: 'answer', id: find.id, answer: [] })
    await expect(a).resolves.toEqual([])
    await expect(b).resolves.toEqual({ hens: [], eggs: [] })
  })

  it('passes on what went wrong, and works on after it', async () => {
    const { detector, worker } = await ready()
    const bad = detector.group([], signal())
    worker.say({ kind: 'failed', id: worker.asked[0]!.id, reason: 'Out of memory' })
    await expect(bad).rejects.toThrow('Out of memory')
    const good = detector.group([], signal())
    worker.say({ kind: 'answer', id: worker.asked[1]!.id, answer: { hens: [], eggs: [] } })
    await expect(good).resolves.toBeDefined()
  })

  it('stops waiting at once, and the next one does not get the late answer', async () => {
    const { detector, worker } = await ready()
    const stop = new AbortController()
    const stopped = detector.group([], stop.signal)
    stop.abort()
    await expect(stopped).rejects.toMatchObject({ name: 'AbortError' })
    const next = detector.group([], signal())
    worker.say({ kind: 'answer', id: worker.asked[0]!.id, answer: { hens: [{ sure: true, marks: [] }], eggs: [] } })
    worker.say({ kind: 'answer', id: worker.asked[1]!.id, answer: { hens: [], eggs: [] } })
    await expect(next).resolves.toEqual({ hens: [], eggs: [] })
  })

  it('sends nothing when it was stopped before', async () => {
    const { detector, worker } = await ready()
    const stop = new AbortController()
    const finding = detector.find(picture, { size: 960 }, stop.signal)
    stop.abort()
    await expect(finding).rejects.toMatchObject({ name: 'AbortError' })
    await settle()
    expect(worker.asked).toHaveLength(0)
    expect(close).toHaveBeenCalled()
  })

  it('leaves nobody waiting when the worker stops, and starts a new one', async () => {
    const { detector, worker } = await ready()
    const lost = detector.group([], signal())
    worker.onerror!({ message: 'Out of memory' })
    await expect(lost).rejects.toThrow('Out of memory')
    await expect(detector.group([], signal())).rejects.toThrow()
    void detector.prepare()
    expect(workers).toHaveLength(2)
  })
})

describe('when the graphics chip gets stuck', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())
  const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms)

  it('gets ready with a new worker that leaves the chip alone', async () => {
    const detector = createDetector(make)
    const done = vi.fn()
    void detector.prepare().then(done)
    workers[0]!.say({ kind: 'graphics', limit: 5000 })
    await pass(4000)
    expect(workers).toHaveLength(1)
    await pass(1000)
    expect(workers[0]!.terminate).toHaveBeenCalled()
    expect(graphics).toEqual([true, false])

    // What the old one still says does not count any more.
    workers[0]!.say({ kind: 'ready' })
    workers[0]!.say({ kind: 'no-model', reason: 'Too late' })
    workers[0]!.onerror!({ message: 'Too late' })
    await pass(0)
    expect(done).not.toHaveBeenCalled()
    workers[1]!.say({ kind: 'ready' })
    await pass(0)
    expect(done).toHaveBeenCalled()
    expect(workers).toHaveLength(2)
  })

  it('lets a slow chip take its time, each time anew', async () => {
    const detector = createDetector(make)
    const preparing = detector.prepare()
    for (let i = 0; i < 5; i++) {
      workers[0]!.say({ kind: 'graphics', limit: 5000 })
      await pass(4000)
      workers[0]!.say({ kind: 'graphics', limit: null })
      await pass(60_000)
    }
    workers[0]!.say({ kind: 'ready' })
    await preparing
    expect(workers).toHaveLength(1)
  })

  it('looks at the same picture again with the new worker', async () => {
    const { detector, worker } = await ready()
    const finding = detector.find(picture, { size: 960 }, signal())
    await pass(0)
    worker.say({ kind: 'graphics', limit: 5000 })
    await pass(5000)
    const [again] = workers[1]!.asked
    expect(again).toEqual({ ...worker.asked[0]!, picture: expect.anything() })
    worker.say({ kind: 'answer', id: again!.id, answer: [{ late: true }] as never })
    workers[1]!.say({ kind: 'ready' })
    workers[1]!.say({ kind: 'answer', id: again!.id, answer: [] })
    await expect(finding).resolves.toEqual([])
  })

  it('stops at once, and does not look again at a picture that nobody wants', async () => {
    const { detector, worker } = await ready()
    const stop = new AbortController()
    const finding = detector.find(picture, { size: 960 }, stop.signal)
    await pass(0)
    worker.say({ kind: 'graphics', limit: 5000 })
    stop.abort()
    await expect(finding).rejects.toMatchObject({ name: 'AbortError' })
    await pass(5000)
    expect(workers[1]!.asked).toHaveLength(0)
  })

  it('says so when the new worker cannot start either, and does not try the chip again', async () => {
    const { detector, worker } = await ready()
    const finding = detector.find(picture, { size: 960 }, signal())
    const failed = expect(finding).rejects.toThrow('No room')
    await pass(0)
    worker.say({ kind: 'graphics', limit: 5000 })
    await pass(5000)
    workers[1]!.say({ kind: 'no-model', reason: 'No room' })
    await failed
    void detector.prepare()
    expect(graphics).toEqual([true, false, false])
  })
})
