import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bigCanvases, showScene, usePretendCanvas } from './testing/pretend-browser.ts'
import { momentsOf, openVideo } from './video.ts'

interface Behaviour {
  duration: number
  /** After this many jumps the element does nothing any more, as in Safari. */
  stuckAfter: number
  opens: boolean
  jumps: number[]
}
let how: Behaviour
const videos = () => document.querySelectorAll('video')

/** Makes the video elements of jsdom, which play nothing, behave like the ones of a phone. */
function behave(video: HTMLVideoElement): void {
  let loaded = false
  let now = 0
  let jumps = 0
  Object.defineProperties(video, {
    load: { value: () => setTimeout(() => (loaded = how.opens && video.hasAttribute('src')), 5) },
    play: { value: async () => {} },
    pause: { value: () => {} },
    // iPhones do not say this for every file.
    duration: { get: () => (loaded ? how.duration : NaN) },
    readyState: { get: () => (loaded ? 4 : 0) },
    videoWidth: { get: () => (loaded ? 960 : 0) },
    videoHeight: { get: () => (loaded ? 720 : 0) },
    error: { get: () => null },
    seeking: { get: () => false },
    currentTime: {
      get: () => now,
      set: (t: number) => {
        if (jumps++ >= how.stuckAfter) return
        now = t
        how.jumps.push(t)
        setTimeout(() => video.dispatchEvent(new Event('seeked')), 5)
      },
    },
  })
  showScene(video, () => ({
    view: { x: 380 + (now / how.duration) * 1040, y: 300, w: 760, h: 570 },
    turned: false,
  }))
}

beforeEach(() => {
  vi.useFakeTimers()
  usePretendCanvas(behave)
  how = { duration: 3, stuckAfter: Infinity, opens: true, jumps: [] }
})
afterEach(() => vi.useRealTimers())

const open = (stop = new AbortController(), onPart: (part: number) => void = () => {}) => {
  const opening = openVideo('blob:1', stop.signal, onPart)
  opening.catch(() => {})
  return opening
}

describe('the moments of a video', () => {
  it('are closer together in a short one', () => {
    expect(momentsOf(2)).toHaveLength(20)
    expect(momentsOf(2)[0]).toBeCloseTo(0.05)
    expect(momentsOf(40)).toHaveLength(200)
    expect(momentsOf(0)).toEqual([0])
  })
})

describe('a saved video', { timeout: 60_000 }, () => {
  it('is read once, and shows any of its pictures again after that', async () => {
    const parts: number[] = []
    const opening = open(undefined, (part) => parts.push(part))
    await vi.advanceTimersByTimeAsync(10_000)
    const source = await opening
    expect(how.jumps).toEqual(momentsOf(3))
    expect(parts[0]).toBe(0)
    expect(parts.at(-1)).toBeCloseTo(0.97, 1)
    expect(source).toMatchObject({ kind: 'sweep', lost: 0 })
    expect(source.shots.length).toBeGreaterThan(9)
    expect(source.shots.at(-1)!.x).toBeGreaterThan(1.2)
    // The big pictures stay in the video.
    expect(bigCanvases()).toHaveLength(0)

    const opened = source.open(source.shots[3]!, new AbortController().signal)
    await vi.advanceTimersByTimeAsync(100)
    expect((await opened).width).toBe(960)
    expect(how.jumps.at(-1)).toBe(source.shots[3]!.t)
    source.close()
    expect(videos()).toHaveLength(0)
  })

  it('is opened again when it gets stuck, and carries on from the same place', async () => {
    how.stuckAfter = 12
    const opening = open()
    await vi.advanceTimersByTimeAsync(30_000)
    await opening
    expect(how.jumps).toEqual(momentsOf(3))
    expect(videos()).toHaveLength(1)
    videos()[0]!.remove()
  })

  it.each([
    ['is stuck for good', { stuckAfter: 0 }],
    ['cannot be read', { opens: false }],
  ])('that %s gives a clear problem and leaves nothing behind', async (_, change) => {
    Object.assign(how, change)
    const opening = open()
    await vi.advanceTimersByTimeAsync(60_000)
    await expect(opening).rejects.toMatchObject({ problem: 'cannot-open-video' })
    expect(videos()).toHaveLength(0)
  })

  it('without a known length gives its first picture', async () => {
    how.duration = Infinity
    const opening = open()
    await vi.advanceTimersByTimeAsync(1000)
    expect((await opening).shots).toHaveLength(1)
    videos()[0]!.remove()
  })

  it('can be stopped while it is read', async () => {
    const stop = new AbortController()
    const opening = open(stop)
    await vi.advanceTimersByTimeAsync(300)
    stop.abort()
    await expect(opening).rejects.toMatchObject({ name: 'AbortError' })
    expect(videos()).toHaveLength(0)
    const jumps = [...how.jumps]
    await vi.advanceTimersByTimeAsync(1000)
    expect(how.jumps).toEqual(jumps)
  })
})
