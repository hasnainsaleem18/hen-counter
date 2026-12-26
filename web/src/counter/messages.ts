import type { Detection } from './decode.ts'
import type { Frame, SweepGroups } from './track/index.ts'

/** How one picture is looked at. */
export interface LookFor {
  /** Points on the long side that the model gets. */
  size: number
  /** Also take hens that are less clear than usual. */
  henMaybe?: number
  /** One of the many pictures of a sweep: use the quick model, if there is one. */
  quick?: boolean
}

export type Job = { kind: 'find'; picture: ImageBitmap; look: LookFor } | { kind: 'group'; frames: Frame[] }

/** From the page to the worker. */
export type Request = { id: number } & Job

export type Answer = Detection[] | SweepGroups

/** Name of a worker that has to leave the graphics chip alone. */
export const WITHOUT_GRAPHICS = 'counter-without-graphics'

/** From the worker to the page. */
export type Reply =
  /** The graphics chip starts something that takes at most `limit` ms. null: it is done. */
  | { kind: 'graphics'; limit: number | null }
  | { kind: 'loading'; done: number; total: number }
  | { kind: 'ready' }
  | { kind: 'no-model'; reason: string }
  | { kind: 'answer'; id: number; answer: Answer }
  | { kind: 'failed'; id: number; reason: string }
