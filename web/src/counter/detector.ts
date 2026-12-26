import type { Detection } from './decode.ts'
import { WITHOUT_GRAPHICS, type Answer, type Job, type LookFor, type Reply, type Request } from './messages.ts'
import type { Frame, SweepGroups } from './track/index.ts'
import { CounterError } from './types.ts'
import { checkStopped, countDown, orStopped } from './wait.ts'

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
  reject(problem: unknown): void
  /** Makes the same job once more, for a new worker. */
  again(): Promise<Job>
}

const startWorker = (graphics: boolean) =>
  new Worker(new URL('./detector.worker.ts', import.meta.url), {
    type: 'module',
    name: graphics ? 'counter' : WITHOUT_GRAPHICS,
  })

export function createDetector(newWorker: (graphics: boolean) => Worker = startWorker): Detector {
  /** Becomes false when the graphics chip got stuck, for as long as the app is open. */
  let graphics = true
  let stopClock = () => {}
  let worker: Worker | null = null
  let ready: Promise<void> | null = null
  let state: { done: number; total: number } | null = null
  let lastId = 0
  const waiting = new Map<number, Waiting>()
  const listeners = new Set<OnLoading>()

  /** The worker is gone or useless: nobody may wait for it any longer, and the next `prepare` starts a new one. */
  const giveUp = (reason: string) => {
    stopClock()
    worker?.terminate()
    worker = null
    ready = null
    state = null
    for (const { reject } of waiting.values()) reject(new Error(reason))
    waiting.clear()
  }

  const send = (id: number, job: Job) =>
    worker?.postMessage({ id, ...job } satisfies Request, job.kind === 'find' ? [job.picture] : [])

  /** Gives everything that is still waited for to the worker that has just taken over. */
  const sendAgain = () => {
    const mine = worker
    for (const [id, { again, reject }] of waiting)
      again().then((job) => {
        if (mine === worker && waiting.has(id)) send(id, job)
        else if (job.kind === 'find') job.picture.close()
      }, reject)
  }

  const start = (): Promise<void> =>
    new Promise((resolve, reject) => {
      const fail = (reason: string) => {
        giveUp(reason)
        reject(new CounterError('model-did-not-load', { cause: new Error(reason) }))
      }
      /** The chip hangs, and a call that hangs cannot be taken back. So its whole worker goes, and a new one does it. */
      const stuck = () => {
        graphics = false
        worker?.terminate()
        begin()
        sendAgain()
      }
      const begin = () => {
        let mine: Worker
        try {
          mine = worker = newWorker(graphics)
        } catch (problem) {
          return fail(String(problem))
        }
        mine.onerror = (event) => {
          if (mine === worker) fail(event.message || 'The worker stopped')
        }
        // Something that a worker said just before it was ended may still arrive.
        mine.onmessage = ({ data }: MessageEvent<Reply>) => {
          if (mine === worker) hear(data)
        }
      }
      const hear = (reply: Reply) => {
        if (reply.kind === 'graphics') {
          stopClock()
          if (reply.limit !== null) stopClock = countDown(reply.limit, stuck)
        } else if (reply.kind === 'loading') {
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
      begin()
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

  const ask = async (job: Job, again: () => Promise<Job>, signal: AbortSignal): Promise<Answer> => {
    const id = ++lastId
    const answer = new Promise<Answer>((resolve, reject) => {
      if (!worker) return reject(new Error('The worker stopped'))
      waiting.set(id, { resolve, reject, again })
      send(id, job)
    })
    // When the person stops, the worker still finishes this one picture. Nobody listens to the answer.
    return orStopped(answer, signal)
  }

  return {
    prepare,
    async find(picture, look, signal) {
      // The worker gets the picture for good, so each try needs its own copy.
      const job = async (): Promise<Job> => {
        checkStopped(signal)
        const bitmap = await createImageBitmap(picture)
        if (signal.aborted) bitmap.close()
        checkStopped(signal)
        return { kind: 'find', picture: bitmap, look }
      }
      return (await ask(await job(), job, signal)) as Detection[]
    },
    async group(frames, signal) {
      const job: Job = { kind: 'group', frames }
      return (await ask(job, async () => job, signal)) as SweepGroups
    },
  }
}
