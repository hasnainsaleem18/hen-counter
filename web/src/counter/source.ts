import type { PathPoint } from './sweep/path.ts'
import type { SmallCopy } from './track/index.ts'
import type { Taken } from './types.ts'
import type { Look } from './quality.ts'

/** One picture of a recording, a video or a photo: everything about it except the picture itself. */
export interface Shot extends PathPoint, Look {
  /** Seconds since the start. */
  t: number
  /** Used to follow each hen from one picture to the next. */
  copy: SmallCopy
}

/** Pictures that are ready to be counted. */
export interface Source extends Taken {
  /** sweep: a moving phone. still: a few pictures of the same place. photo: one photo, or the pieces of a very wide one. */
  readonly kind: 'sweep' | 'still' | 'photo'
  readonly shots: Shot[]
  /** How many pictures did not fit the one before: there the phone moved too fast. */
  readonly lost: number
  /** Gives the big picture of a shot. The caller frees it. */
  open(shot: Shot, signal: AbortSignal): Promise<HTMLCanvasElement>
  /** Gives all memory back. */
  close(): void
}
