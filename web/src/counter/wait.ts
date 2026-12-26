/** Waiting that ends at once when the person stops. */

const AbortError = 'AbortError'

/** The error to give when `signal` was stopped. Its message says why, if that is known. */
function stopError(signal: AbortSignal): DOMException {
  const reason: unknown = signal.reason
  if (reason instanceof DOMException && reason.name === AbortError) return reason
  return new DOMException('Stopped', AbortError)
}

export function checkStopped(signal: AbortSignal): void {
  if (signal.aborted) throw stopError(signal)
}

/** Gives what `work` gives, but does not wait for it any longer when the person stops. */
export function orStopped<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const stop = () => reject(stopError(signal))
    if (signal.aborted) stop()
    signal.addEventListener('abort', stop, { once: true })
    work.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop))
  })
}

export function sleep(ms: number, signal: AbortSignal): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const over = new Promise<void>((resolve) => (timer = setTimeout(resolve, ms)))
  return orStopped(over, signal).finally(() => clearTimeout(timer))
}

/**
 * Calls `late` after `ms`, unless the function it gives is called first. It counts seconds and does not look at the
 * clock: a phone that was locked for an hour was not slow.
 */
export function countDown(ms: number, late: () => void): () => void {
  const stop = () => clearInterval(timer)
  let left = ms
  const timer = setInterval(() => {
    left -= 1000
    if (left > 0) return
    stop()
    late()
  }, 1000)
  return stop
}

/** Looks again and again until `ok` is true. Gives false when that takes longer than `ms`. */
export async function until(ok: () => boolean, ms: number, signal: AbortSignal, every = 15): Promise<boolean> {
  const end = performance.now() + ms
  checkStopped(signal)
  while (!ok()) {
    if (performance.now() > end) return false
    await sleep(every, signal)
  }
  return true
}

/** A signal that stops together with `signal`, and that can also be stopped on its own. */
export function follow(signal: AbortSignal): { signal: AbortSignal; stop(reason: DOMException): void; done(): void } {
  const own = new AbortController()
  const stop = () => own.abort(stopError(signal))
  if (signal.aborted) stop()
  signal.addEventListener('abort', stop, { once: true })
  return {
    signal: own.signal,
    stop: (reason) => own.abort(reason),
    done: () => signal.removeEventListener('abort', stop),
  }
}
