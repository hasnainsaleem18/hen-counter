import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Detector } from './detector.ts'
import { createCounter, CounterError, type Progress } from './index.ts'
import type { Source } from './source.ts'
import { pretendDetector, showScene, usePretendCanvas } from './testing/pretend-browser.ts'

beforeEach(() => {
  usePretendCanvas()
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:1'), revokeObjectURL: vi.fn() }))
})
afterEach(() => vi.unstubAllGlobals())

/** An image element that opens, fails, or never ends. */
function pretendImage(decode: () => Promise<void>) {
  class PretendImage {
    src = ''
    width = 1200
    height = 900
    naturalWidth = 1200
    naturalHeight = 900
    decode = decode
    constructor() {
      showScene(this, { view: { x: 900, y: 300, w: 760, h: 570 }, turned: false })
    }
  }
  vi.stubGlobal('Image', PretendImage)
}

const photo = new File(['x'], 'hens.jpg', { type: 'image/jpeg' })

function options() {
  const stop = new AbortController()
  const told: Progress[] = []
  return { stop, told, o: { signal: stop.signal, onProgress: (p: Progress) => void told.push(p) } }
}

const failing = (over: Partial<Detector>) => ({ ...pretendDetector(), ...over })

describe('a saved photo', () => {
  it('is opened, counted and closed, and the screen hears of each step', async () => {
    pretendImage(async () => {})
    const { o, told } = options()
    const result = await createCounter(pretendDetector()).countFile(photo, o)
    expect(result.dots.length).toBeGreaterThan(15)
    expect(new Set(told.map((p) => p.step))).toEqual(new Set(['reading', 'loading', 'counting']))
    expect(told.find((p) => p.step === 'loading')).toEqual({ step: 'loading', done: 1, total: 1 })
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:1')
  })

  it('that cannot be opened', async () => {
    pretendImage(() => Promise.reject(new DOMException('Broken', 'EncodingError')))
    const counting = createCounter(pretendDetector()).countFile(photo, options().o)
    await expect(counting).rejects.toMatchObject({ problem: 'cannot-open-photo' })
    expect(URL.revokeObjectURL).toHaveBeenCalled()
  })

  it('can be stopped while it opens', async () => {
    pretendImage(() => new Promise(() => {}))
    const { o, stop } = options()
    const counting = createCounter(pretendDetector()).countFile(photo, o)
    stop.abort()
    await expect(counting).rejects.toMatchObject({ name: 'AbortError' })
    await vi.waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalled())
  })

  it('is not read to the end when the model does not load', async () => {
    pretendImage(() => new Promise(() => {}))
    const detector = failing({ prepare: () => Promise.reject(new CounterError('model-did-not-load')) })
    await expect(createCounter(detector).countFile(photo, options().o)).rejects.toMatchObject({
      problem: 'model-did-not-load',
    })
  })
})

describe('pictures that were just taken', () => {
  const taken = (): Source => ({
    kind: 'still',
    shots: [{ x: 0, y: 0, ok: true, t: 0, sharp: 1, brightness: 100, copy: { w: 1, h: 1, rgb: new Uint8Array(3) } }],
    pictures: 1,
    lost: 0,
    open: async () => {
      const canvas = document.createElement('canvas')
      showScene(canvas, { view: { x: 900, y: 300, w: 760, h: 570 }, turned: false })
      return canvas
    },
    close: vi.fn(),
  })

  it('are given back after the count', async () => {
    const source = taken()
    await createCounter(pretendDetector()).count(source, options().o)
    expect(source.close).toHaveBeenCalled()
  })

  it('are given back when the person stops, also while the model loads', async () => {
    const source = taken()
    const { o, stop } = options()
    const counting = createCounter(failing({ prepare: () => new Promise(() => {}) })).count(source, o)
    stop.abort()
    await expect(counting).rejects.toMatchObject({ name: 'AbortError' })
    expect(source.close).toHaveBeenCalled()
  })

  it('stay after a problem, so that the person can try again', async () => {
    const source = taken()
    const detector = pretendDetector()
    detector.find.mockRejectedValueOnce(new Error('Out of memory'))
    const counter = createCounter(detector)
    await expect(counter.count(source, options().o)).rejects.toMatchObject({
      problem: 'counting-failed',
      cause: new Error('Out of memory'),
    })
    expect(source.close).not.toHaveBeenCalled()
    await expect(counter.count(source, options().o)).resolves.toMatchObject({ pictures: 1 })
  })
})
