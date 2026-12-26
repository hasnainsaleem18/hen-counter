import { keepAwake } from './awake.ts'
import { countSource } from './count.ts'
import { createDetector, type Detector } from './detector.ts'
import { openFile } from './file.ts'
import { record } from './record.ts'
import type { Source } from './source.ts'
import { CounterError, type Counter, type CountResult, type Progress } from './types.ts'
import { checkStopped, follow, orStopped } from './wait.ts'

export * from './types.ts'

interface Options {
  signal: AbortSignal
  onProgress: (p: Progress) => void
}

/** Stopped by the person: an AbortError. Everything else: a CounterError that the screens have words for. */
function rethrow(problem: unknown, signal: AbortSignal): never {
  checkStopped(signal)
  throw problem instanceof CounterError ? problem : new CounterError('counting-failed', { cause: problem })
}

export function createCounter(detector: Detector = createDetector()): Counter {
  const prepare = (onProgress?: (p: Progress) => void) =>
    detector.prepare(onProgress && ((done, total) => onProgress({ step: 'loading', done, total })))

  const countOnce = async (source: Source, o: Options): Promise<CountResult> => {
    await orStopped(prepare(o.onProgress), o.signal)
    return countSource(source, detector, o)
  }

  return {
    prepare,
    record,

    async count(taken, o) {
      // `record` is the only one that makes these, so it is always one of ours.
      const source = taken as Source
      const letSleep = keepAwake()
      try {
        const result = await countOnce(source, o)
        source.close()
        return result
      } catch (problem) {
        // After a real problem the pictures stay, so that the person can try once more.
        if (o.signal.aborted) source.close()
        return rethrow(problem, o.signal)
      } finally {
        letSleep()
      }
    },

    async countFile(file, o) {
      const letSleep = keepAwake()
      const own = follow(o.signal)
      const reading = openFile(file, { signal: own.signal, onProgress: o.onProgress })
      try {
        // The model loads meanwhile. When it cannot be loaded, reading on is useless.
        const source = await Promise.race([reading, prepare().then(() => reading)])
        return await countOnce(source, o)
      } catch (problem) {
        return rethrow(problem, o.signal)
      } finally {
        own.stop(new DOMException('Over', 'AbortError'))
        own.done()
        reading.then(
          (source) => source.close(),
          () => {},
        )
        letSleep()
      }
    },
  }
}
