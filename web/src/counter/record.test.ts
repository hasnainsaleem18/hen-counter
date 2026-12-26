import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { countSource } from './count.ts'
import { usualLength } from './habits.ts'
import { record } from './record.ts'
import type { Source } from './source.ts'
import {
  bigCanvases,
  changeLight,
  hens,
  pretendCamera,
  pretendDetector,
  usePretendCanvas,
} from './testing/pretend-browser.ts'
import type { RecordingState } from './types.ts'

const SWEEP = 14_000

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  usePretendCanvas()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** Starts a recording. The phone waits a moment, goes to the other side in 14 seconds, and waits there. */
async function start(mode: 'sweep' | 'picture' = 'sweep', speed = 1) {
  const began = performance.now()
  const camera = pretendCamera(() => {
    const part = ((performance.now() - began - 1500) * speed) / (SWEEP - 3000)
    return Math.max(0, Math.min(1, part))
  })
  const stop = new AbortController()
  const states: RecordingState[] = []
  const recording = await record({ mode, video: camera.video, signal: stop.signal, onState: (s) => states.push(s) })
  return { ...camera, stop, states, recording }
}

const hide = (hidden: boolean) => {
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden)
  document.dispatchEvent(new Event('visibilitychange'))
}

describe('recording a sweep', () => {
  it('keeps few pictures, turns the camera off, and every hen in them is counted once', async () => {
    const { recording, states, state, video } = await start()
    await vi.advanceTimersByTimeAsync(SWEEP)
    recording.finish()
    await vi.advanceTimersByTimeAsync(200)
    const taken = (await recording.taken) as Source

    expect(state.stopped).toBe(1)
    expect(video.srcObject).toBeNull()
    expect(state.released).toBe(true)
    expect(taken.pictures).toBeGreaterThan(20)
    expect(taken.pictures).toBeLessThan(45)
    expect(states.every((s) => s.hint === 'good')).toBe(true)
    expect(states.at(-1)!.along).toBeGreaterThan(0.85)
    expect(states.at(-1)!.seconds).toBeCloseTo(SWEEP / 1000, 0)
    expect(usualLength(false)).toBeCloseTo(1040 / 760, 1)
    // Finished pictures are JPEGs by now. Only the last one is still a canvas.
    expect(bigCanvases()).toHaveLength(1)

    vi.useRealTimers()
    const result = await countSource(taken, pretendDetector(), {
      signal: new AbortController().signal,
      onProgress: () => {},
    })
    expect(result.dots).toHaveLength(hens.length)
    expect(result).toMatchObject({ tooFast: false, quality: 'good', pictures: taken.pictures })
  }, 60_000)

  it('ends by itself after the longest time', async () => {
    const { recording, states } = await start('sweep', 0.4)
    await vi.advanceTimersByTimeAsync(41_000)
    await expect(recording.taken).resolves.toMatchObject({ kind: 'sweep' })
    expect(states.at(-1)!.seconds).toBeGreaterThan(39)
  }, 60_000)

  it('warns when the phone moves too fast', async () => {
    const { states, stop } = await start('sweep', 5)
    await vi.advanceTimersByTimeAsync(3000)
    expect(states.map((s) => s.hint)).toContain('fast')
    stop.abort()
  })

  it('warns when it is too dark', async () => {
    changeLight((value) => value * 0.2)
    const { states, stop } = await start()
    await vi.advanceTimersByTimeAsync(2500)
    expect(states.at(-1)!.hint).toBe('dark')
    stop.abort()
  })

  it('starts again by itself when the phone is turned', async () => {
    const { recording, states, state } = await start()
    await vi.advanceTimersByTimeAsync(4000)
    expect(states.at(-1)!.seconds).toBeGreaterThan(3)
    Object.assign(state, { w: 480, h: 640 })
    await vi.advanceTimersByTimeAsync(500)
    expect(states.at(-1)!.seconds).toBeLessThan(1)
    recording.finish()
    await vi.advanceTimersByTimeAsync(200)
    const { shots } = (await recording.taken) as Source
    expect(shots.length).toBeGreaterThan(0)
    expect(shots.every((s) => s.copy.h > s.copy.w)).toBe(true)
  })

  it('gives at least one picture, however fast Done is pressed', async () => {
    const { recording } = await start()
    recording.finish()
    await vi.advanceTimersByTimeAsync(200)
    await expect(recording.taken).resolves.toMatchObject({ pictures: 1 })
  })
})

describe('taking a picture', () => {
  it('waits for the button, then takes a few pictures', async () => {
    const { recording, state } = await start('picture', 0)
    await vi.advanceTimersByTimeAsync(5000)
    recording.finish()
    await vi.advanceTimersByTimeAsync(1500)
    await expect(recording.taken).resolves.toMatchObject({ kind: 'still', pictures: 6 })
    expect(state.stopped).toBe(1)
  })
})

describe('stopping', () => {
  it.each(['sweep', 'picture'] as const)('leaves no camera on and no picture in memory (%s)', async (mode) => {
    const { recording, stop, state, states } = await start(mode)
    await vi.advanceTimersByTimeAsync(3000)
    stop.abort()
    await expect(recording.taken).rejects.toMatchObject({ name: 'AbortError' })
    await vi.advanceTimersByTimeAsync(1000)
    expect(state).toMatchObject({ stopped: 1, released: true })
    expect(bigCanvases()).toHaveLength(0)
    const told = states.length
    await vi.advanceTimersByTimeAsync(1000)
    expect(states).toHaveLength(told)
  })

  it('stops when the page is hidden and says why', async () => {
    const { recording, state } = await start()
    await vi.advanceTimersByTimeAsync(1000)
    hide(true)
    await expect(recording.taken).rejects.toMatchObject({
      name: 'AbortError',
      message: expect.stringMatching(/hidden/),
    })
    expect(state.stopped).toBe(1)
  })

  it('says so when the phone takes the camera away', async () => {
    const { recording, state } = await start()
    await vi.advanceTimersByTimeAsync(1000)
    state.active = false
    await vi.advanceTimersByTimeAsync(500)
    await expect(recording.taken).rejects.toMatchObject({ problem: 'camera-did-not-start' })
  })
})

describe('opening the camera', () => {
  const open = async (problem?: string) => {
    const camera = pretendCamera(() => 0)
    if (problem) camera.getUserMedia.mockRejectedValue(new DOMException('No', problem))
    const stop = new AbortController()
    const opening = record({ mode: 'sweep', video: camera.video, signal: stop.signal, onState: () => {} })
    opening.catch(() => {})
    return { ...camera, stop, opening }
  }

  it.each([
    ['NotAllowedError', 'camera-blocked'],
    ['NotFoundError', 'no-camera'],
    ['NotReadableError', 'camera-did-not-start'],
    ['AbortError', 'camera-did-not-start'],
  ])('%s becomes %s', async (name, problem) => {
    const { opening, state } = await open(name)
    await expect(opening).rejects.toMatchObject({ problem })
    expect(state.released).toBe(true)
  })

  it('says that there is no camera on a page that may not use one', async () => {
    const camera = pretendCamera(() => 0)
    vi.stubGlobal('navigator', { userAgent: '' })
    const o = { mode: 'sweep' as const, video: camera.video, signal: new AbortController().signal, onState: () => {} }
    await expect(record(o)).rejects.toMatchObject({ problem: 'no-camera' })
  })

  it('gives up when no picture comes', async () => {
    const { opening, state } = await open()
    state.w = 0
    await vi.advanceTimersByTimeAsync(6000)
    await expect(opening).rejects.toMatchObject({ problem: 'camera-did-not-start' })
    expect(state.stopped).toBe(1)
  })

  it('turns the camera off when the person stops before it is open', async () => {
    const { opening, stop, state, getUserMedia } = await open()
    const real = getUserMedia.getMockImplementation()!
    stop.abort()
    await expect(opening).rejects.toMatchObject({ name: 'AbortError' })

    getUserMedia.mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve(real()), 3000)))
    const late = new AbortController()
    const video = document.createElement('video')
    const asking = record({ mode: 'sweep', video, signal: late.signal, onState: () => {} })
    asking.catch(() => {})
    await vi.advanceTimersByTimeAsync(1000)
    late.abort()
    await expect(asking).rejects.toMatchObject({ name: 'AbortError' })
    await vi.advanceTimersByTimeAsync(3000)
    expect(state.stopped).toBe(state.opened)
  })
})

describe('the wide lens', () => {
  it('starts wide, switches back by starting again, and remembers the choice', async () => {
    const began = pretendCamera(() => 0)
    began.enumerateDevices.mockResolvedValue([
      { kind: 'videoinput', label: 'Front Ultra Wide Camera', deviceId: 'front' },
      { kind: 'videoinput', label: 'Back Ultra Wide Camera', deviceId: 'wide' },
    ])
    const states: RecordingState[] = []
    const stop = new AbortController()
    const recording = await record({
      mode: 'sweep',
      video: began.video,
      signal: stop.signal,
      onState: (s) => states.push(s),
    })
    expect(recording).toMatchObject({ canGoWide: true, wide: true })
    expect(began.getUserMedia).toHaveBeenLastCalledWith(
      expect.objectContaining({ video: expect.objectContaining({ deviceId: { exact: 'wide' } }) }),
    )

    await vi.advanceTimersByTimeAsync(3000)
    const switched = recording.setWide(false)
    await vi.advanceTimersByTimeAsync(300)
    await switched
    expect(recording.wide).toBe(false)
    expect(states.at(-1)!.seconds).toBeLessThan(1)
    expect(began.state.opened - began.state.stopped).toBe(1)

    stop.abort()
    await expect(recording.taken).rejects.toMatchObject({ name: 'AbortError' })
    await expect(recording.setWide(true)).resolves.toBeUndefined()

    const next = new AbortController()
    const again = await record({ mode: 'sweep', video: began.video, signal: next.signal, onState: () => {} })
    expect(again).toMatchObject({ canGoWide: true, wide: false })
    next.abort()
  })
})
