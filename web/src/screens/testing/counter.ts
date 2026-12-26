/** Stands in for '@/counter' in the tests of the screens. A test decides when the camera and the count answer. */
import { vi } from 'vitest'
import type { Counter, CountResult, Dot, Progress, Recording, RecordingState, Taken } from '@/counter/types'

export { CounterError } from '@/counter/types'

const never = () => new Promise<never>(() => {})

export const dot = (id: number, more: Partial<Dot> = {}): Dot => ({
  id,
  kind: 'hen',
  x: id / 100,
  y: 0.5,
  w: 0.05,
  h: 0.15,
  sure: true,
  ...more,
})

/** 56 hens, two of them not sure, and one egg. */
export function result(more: Partial<CountResult> = {}): CountResult {
  const picture = document.createElement('canvas')
  picture.width = 1800
  picture.height = 600
  return {
    picture,
    dots: [
      ...Array.from({ length: 56 }, (_, i) => dot(i + 1, { sure: i !== 3 && i !== 7 })),
      dot(57, { kind: 'egg', x: 0.9 }),
    ],
    repeats: [{ x: 0.95, y: 0.5 }],
    tooFast: false,
    quality: 'good',
    pictures: 38,
    ms: 20_000,
    ...more,
  }
}

function example() {
  /** The camera, as the test moves it. */
  const camera = {
    onState: (_state: RecordingState) => {},
    signal: undefined as AbortSignal | undefined,
    take: (_taken: Taken) => {},
    fail: (_error: unknown) => {},
    finish: vi.fn(),
    setWide: vi.fn(async (_wide: boolean) => {}),
  }
  const counter = {
    prepare: vi.fn<Counter['prepare']>(async () => {}),
    record: vi.fn<Counter['record']>(async ({ signal, onState }) => {
      camera.signal = signal
      camera.onState = onState
      const taken = new Promise<Taken>((resolve, reject) => {
        camera.take = resolve
        camera.fail = reject
      })
      const recording: Recording = {
        canGoWide: true,
        wide: true,
        setWide: async (wide) => {
          await camera.setWide(wide)
          recording.wide = wide
        },
        finish: camera.finish,
        taken,
      }
      return recording
    }),
    count: vi.fn<Counter['count']>(never),
    countFile: vi.fn<Counter['countFile']>(never),
  }
  return { camera, counter, onProgress: (_progress: Progress) => {} }
}

export let fake = example()

export function resetCounter() {
  fake = example()
}

/** The app keeps one counter for as long as it is open, so this one always asks the newest fake. */
export const createCounter = (): Counter => ({
  prepare: (...args) => fake.counter.prepare(...args),
  record: (...args) => fake.counter.record(...args),
  count: (...args) => fake.counter.count(...args),
  countFile: (...args) => fake.counter.countFile(...args),
})
