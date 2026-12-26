import type { Detection } from './decode.ts'
import type { Answer, Job, LookFor, Reply, Request } from './messages.ts'
import type { Frame, SweepGroups } from './track/index.ts'
import { CounterError } from './types.ts'
import { checkStopped, orStopped } from './wait.ts'

type OnLoading = (done: number, total: number) => void

/** The page's side of the worker. */
export interface Detector {
  /** Gets the model ready. Safe to call many times: it loads once, and tries again after a failure. */
  prepare(onLoading?: OnLoading): Promise<void>
  find(picture: HTMLCanvasElement, look: LookFor, signal: AbortSignal): Promise<Detection[]>
  group(frames: Frame[], signal: AbortSignal): Promise<SweepGroups>
}

interface Waiting {
  resolve(answer: Answer): void
  reject(problem: Error): void
}

const startWorker = () => new Worker(new URL('./detector.worker.ts', import.meta.url), { type: 'module' })

export function createDetector(newWorker: () => Worker = startWorker): Detector {
  let worker: Worker | null = null
  let ready: Promise<void> | null = null
  let state: { done: number; total: number } | null = null
  let lastId = 0
  const waiting = new Map<number, Waiting>()
  const listeners = new Set<OnLoading>()

  /** The worker is gone or useless: nobody may wait for it any longer, and the next `prepare` starts a new one. */
  const giveUp = (reason: string) => {
    worker?.terminate()
    worker = null
    ready = null
    state = null
    for (const { reject } of waiting.values()) reject(new Error(reason))
    waiting.clear()
  }

  const start = (): Promise<void> =>
    new Promise((resolve, reject) => {
      const fail = (reason: string) => {
        giveUp(reason)
        reject(new CounterError('model-did-not-load', { cause: reason }))
      }
      try {
        worker = newWorker()
      } catch (problem) {
        return fail(String(problem))
      }
      worker.onerror = (event) => fail(event.message || 'The worker stopped')
      worker.onmessage = ({ data: reply }: MessageEvent<Reply>) => {
        if (reply.kind === 'loading') {
          state = { done: reply.done, total: reply.total }
          for (const tell of listeners) tell(reply.done, reply.total)
        } else if (reply.kind === 'ready') resolve()
        else if (reply.kind === 'no-model') fail(reply.reason)
        else {
          const job = waiting.get(reply.id)
          waiting.delete(reply.id)
          if (reply.kind === 'answer') job?.resolve(reply.answer)
          else job?.reject(new Error(reply.reason))
        }
      }
    })

  const prepare = async (onLoading?: OnLoading) => {
    ready ??= start()
    if (!onLoading) return ready
    if (state) onLoading(state.done, state.total)
    listeners.add(onLoading)
    try {
      await ready
    } finally {
      listeners.delete(onLoading)
    }
  }

  const ask = async (job: Job, transfer: Transferable[], signal: AbortSignal): Promise<Answer> => {
    const id = ++lastId
    const answer = new Promise<Answer>((resolve, reject) => {
      if (!worker) return reject(new Error('The worker stopped'))
      waiting.set(id, { resolve, reject })
      worker.postMessage({ id, ...job } satisfies Request, transfer)
    })
    // When the person stops, the worker still finishes this one picture. Nobody listens to the answer.
    return orStopped(answer, signal)
  }

  return {
    prepare,
    async find(picture, look, signal) {
      checkStopped(signal)
      const bitmap = await createImageBitmap(picture)
      if (signal.aborted) bitmap.close()
      checkStopped(signal)
      return (await ask({ kind: 'find', picture: bitmap, look }, [bitmap], signal)) as Detection[]
    },
    async group(frames, signal) {
      return (await ask({ kind: 'group', frames }, [], signal)) as SweepGroups
    },
  }
}
