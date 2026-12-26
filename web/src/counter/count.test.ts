import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { countSource } from './count.ts'
import type { Detection } from './decode.ts'
import type { Detector } from './detector.ts'
import { Follower, SmallCopies } from './follower.ts'
import { newCanvas } from './picture.ts'
import type { Shot, Source } from './source.ts'
import {
  bigCanvases,
  hens,
  perfectLook,
  pretendDetector,
  sceneOf,
  showScene,
  usePretendCanvas,
} from './testing/pretend-browser.ts'
import { across } from './testing/drawn-sweep.ts'
import type { Progress } from './types.ts'

beforeEach(() => usePretendCanvas())
afterEach(() => vi.unstubAllGlobals())

const PICTURE = { w: 960, h: 720 }

/** Pictures of the drawn shed, seen from these places (0 left end, 1 right end). */
function sourceOf(way: number[], kind: Source['kind'] = 'sweep'): Source {
  const follower = new Follower()
  const views = new Map<Shot, { x: number; y: number; w: number; h: number }>()
  way.forEach((part, i) => {
    const eye = newCanvas(PICTURE.w, PICTURE.h)
    const view = { x: 380 + part * 1040, y: 300, w: 760, h: 570 }
    showScene(eye, { view, turned: false })
    views.set(follower.add(eye, PICTURE.w, PICTURE.h, i / 5), view)
    eye.width = 0
  })
  return {
    kind,
    shots: [...views.keys()],
    pictures: views.size,
    lost: follower.lost,
    open: async (shot) => {
      const picture = newCanvas(PICTURE.w, PICTURE.h)
      showScene(picture, { view: views.get(shot)!, turned: false })
      return picture
    },
    close: vi.fn(),
  }
}

async function count(source: Source, detector: Detector = pretendDetector(), stop = new AbortController()) {
  const told: Progress[] = []
  const result = countSource(source, detector, { signal: stop.signal, onProgress: (p) => told.push(p) })
  return { result: await result, told }
}
const counting = (told: Progress[]) => told.filter((p) => p.step === 'counting')

describe('a sweep', () => {
  it('counts every hen once and puts each dot on its hen in the wide picture', async () => {
    const { result, told } = await count(sourceOf(across(32)))
    expect(result.dots).toHaveLength(hens.length)
    expect(result.dots.map((d) => d.id)).toEqual(hens.map((_, i) => i + 1))
    expect(result).toMatchObject({ pictures: 32, tooFast: false, quality: 'good' })
    expect(result.ms).toBeGreaterThan(0)

    // The dots in points of the drawing. The wide picture starts a little after the left end of the shed.
    const scale = PICTURE.w / 760
    const dots = result.dots.map((d) => ({
      x: (d.x * result.picture.width) / scale,
      y: (d.y * result.picture.height) / scale,
    }))
    const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length
    const left = mean(hens.map((h) => h.x)) - mean(dots.map((d) => d.x))
    const top = mean(hens.map((h) => h.y)) - mean(dots.map((d) => d.y))
    for (const hen of hens) {
      const nearest = Math.min(...dots.map((d) => Math.hypot(d.x + left - hen.x, d.y + top - hen.y)))
      expect(nearest).toBeLessThan(0.2 * hen.w)
    }
    expect(result.dots.every((d) => d.w > 0 && d.w < 0.2 && d.h > 0 && d.h < 0.4)).toBe(true)

    const steps = counting(told)
    expect(steps[0]).toMatchObject({ picture: 1, part: 0, secondsLeft: null })
    expect(steps.map((p) => p.part)).toEqual([...steps.map((p) => p.part)].sort((a, b) => a - b))
    expect(steps.at(-1)).toMatchObject({ picture: steps.at(-1)!.of })
    expect(told.at(-1)).toEqual({ step: 'checking' })
    expect(steps.at(-1)!.preview!.width).toBeGreaterThan(0)
    // Only the result, and the two previews that the screen may still show.
    expect(bigCanvases()).toHaveLength(3)
  }, 60_000)

  it('shows hens in the few shown pictures only, and gives the others their own small picture', async () => {
    const detector = pretendDetector()
    // The group of a hen that no shown picture has: it is only in picture 9.
    const found = perfectLook
    const source = sourceOf(across(32))
    const only = { ...found, kind: 'hen', p: 0.9, sure: true, x: 0.5, y: 0.1, w: 0.1, h: 0.1 } as Detection
    let looks = 0
    detector.find.mockImplementation(async (picture, look) => {
      const list = found(picture)
      if (look.size !== 960) return list
      return looks++ === 9 ? [...list, only] : list
    })
    detector.group.mockImplementation(async (frames) => ({
      hens: [{ sure: false, marks: [[9, frames[9]!.hens.length - 1]] }],
      eggs: [],
    }))
    const { result } = await count(source, detector)
    expect(result.dots).toEqual([expect.objectContaining({ id: 1, kind: 'hen', sure: false })])
    expect(result.dots[0]!.w).toBeGreaterThan(0)
    // The last thing painted is that hen, cut out of picture 9.
    const { view } = sceneOf(result.picture)
    expect(view.w).toBeCloseTo(76, 0)
    expect(view.x).toBeCloseTo(380 + across(32)[9]! * 1040, 0)
  }, 60_000)

  it('works the same when the phone moved up or down', async () => {
    const source = sourceOf(across(32))
    // The same sweep, lying on its side: the way of the phone now runs down.
    const shots = source.shots.map((s) => ({ ...s, x: s.y, y: s.x }))
    const open = source.open
    const tall: Source = { ...source, shots, open: (shot, signal) => open(source.shots[shots.indexOf(shot)]!, signal) }
    const detector = pretendDetector()
    detector.group.mockImplementation(async (frames) => ({
      hens: frames[0]!.hens.map((_, i) => ({ sure: true, marks: [[0, i]] })),
      eggs: [],
    }))
    const { result } = await count(tall, detector)
    expect(result.picture.height).toBeGreaterThan(result.picture.width)
    expect(result.dots.length).toBeGreaterThan(10)
    expect(result.dots.every((d) => d.x >= 0 && d.x <= 1 && d.y >= 0 && d.y <= 1)).toBe(true)
  }, 60_000)
})

describe('a phone that was held still', () => {
  it('counts one real picture', async () => {
    const { result, told } = await count(sourceOf([0.3, 0.3, 0.3, 0.3, 0.3, 0.3], 'still'))
    expect(result.pictures).toBe(3)
    expect(counting(told).at(-1)).toMatchObject({ picture: 3, of: 3 })
    expect(result.dots.length).toBeGreaterThan(15)
    expect(result.picture.width).toBe(PICTURE.w)
    expect(bigCanvases()).toHaveLength(3)
  })

  it('does the same for a video in which the phone hardly moved', async () => {
    const { result } = await count(sourceOf([0.3, 0.31, 0.32, 0.31]))
    expect(result).toMatchObject({ pictures: 3, tooFast: false })
  })
})

it('says that a sweep was too fast when it could not be followed at all', async () => {
  const { result } = await count(sourceOf([0, 0, 1, 1, 0, 0]))
  expect(result).toMatchObject({ pictures: 3, tooFast: true })
})

describe('a photo', () => {
  it('is counted as it is', async () => {
    const { result } = await count(sourceOf([0.5], 'photo'))
    expect(result.pictures).toBe(1)
    const picture = newCanvas(PICTURE.w, PICTURE.h)
    showScene(picture, { view: { x: 900, y: 300, w: 760, h: 570 }, turned: false })
    expect(result.dots).toHaveLength(perfectLook(picture).length)
  })

  it('that is a panorama is put together again, each hen once', async () => {
    const source = sourceOf([0, 0, 0], 'photo')
    const starts = [0, 0.55, 1040 / 760]
    const copies = new SmallCopies()
    const shots = starts.map((x) => ({ ...source.shots[0]!, x, y: 0 }))
    const picture = (x: number) => {
      const canvas = newCanvas(PICTURE.w, PICTURE.h)
      showScene(canvas, { view: { x: 380 + x * 760, y: 300, w: 760, h: 570 }, turned: false })
      return canvas
    }
    expect(copies.take(picture(0), PICTURE.w, PICTURE.h).brightness).toBeGreaterThan(50)
    const { result } = await count({ ...source, shots, open: async (shot) => picture(shot.x) })
    expect(result.pictures).toBe(3)
    // Two hens that nearly hide each other at a seam can become one, but none may count twice.
    expect(result.dots.length).toBeGreaterThanOrEqual(hens.length - 1)
    expect(result.dots.length).toBeLessThanOrEqual(hens.length)
    expect(result.picture.width).toBeGreaterThan(result.picture.height * 2)
  })
})

describe('stopping a count', () => {
  /** Stops at the n-th look at a picture, or while the hens are grouped. */
  const stopAt = (when: number | 'group') => {
    const stop = new AbortController()
    const detector = pretendDetector()
    let looks = 0
    detector.find.mockImplementation(async (picture) => {
      if (looks++ === when) stop.abort()
      if (stop.signal.aborted) throw stop.signal.reason
      return perfectLook(picture)
    })
    if (when === 'group') {
      detector.group.mockImplementation(async () => {
        stop.abort()
        throw stop.signal.reason
      })
    }
    return { stop, detector }
  }

  it.each([0, 4, 12, 'group' as const])('leaves no picture in memory (stopped at %s)', async (when) => {
    const { stop, detector } = stopAt(when)
    await expect(count(sourceOf(across(24)), detector, stop)).rejects.toMatchObject({ name: 'AbortError' })
    // The previews belong to the screen.
    expect(bigCanvases().length).toBeLessThanOrEqual(2)
  })
})
