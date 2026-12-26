import type { Progress } from '@/counter/types'

const mega = 1_000_000

/** "12 of 38 MB" */
export const megabytes = (done: number, total: number) => `${Math.round(done / mega)} of ${Math.round(total / mega)} MB`

/** In steps of five seconds, so that the words do not change all the time. */
const secondsLeft = (seconds: number) =>
  seconds <= 5 ? 'A few seconds left' : `About ${Math.ceil(seconds / 5) * 5} seconds left`

export interface ProgressWords {
  /** What happens now. */
  now: string
  /** How far it is, in words. */
  far: string
  /** 0 to 1 */
  part: number
}

export function progressWords(progress: Progress | null): ProgressWords {
  switch (progress?.step) {
    case undefined:
      return { now: 'Getting the pictures ready', far: '', part: 0 }
    case 'loading':
      return {
        now: 'Getting the counter ready, first time only',
        far: megabytes(progress.done, progress.total),
        part: progress.total > 0 ? progress.done / progress.total : 0,
      }
    case 'reading':
      return { now: 'Getting the pictures ready', far: '', part: progress.part }
    case 'counting':
      return {
        now: progress.secondsLeft === null ? 'Looking for hens' : secondsLeft(progress.secondsLeft),
        far: progress.of > 1 ? `Picture ${progress.picture} of ${progress.of}` : '',
        part: progress.part,
      }
    case 'checking':
      return { now: 'Making sure that no hen is counted twice', far: '', part: 1 }
  }
}
