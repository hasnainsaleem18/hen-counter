/** The only things the screens may use from the counter. */

export type Kind = 'hen' | 'egg'

/** One hen or egg. Places and sizes are parts (0 to 1) of the result picture. */
export interface Dot {
  id: number
  kind: Kind
  x: number
  y: number
  w: number
  h: number
  /** false: shown yellow, the person is asked to check it */
  sure: boolean
}

export interface CountResult {
  /** One wide picture made from the sweep, or the photo itself. */
  picture: HTMLCanvasElement
  dots: Dot[]
  /** The same hen seen a second time: shown as an empty ring, not counted. */
  repeats: { x: number; y: number }[]
  /** The phone moved too fast in one place, so hens may be missing. */
  tooFast: boolean
  /** The pictures were too dark or not sharp enough to trust the number. */
  quality: 'good' | 'dark' | 'blurry'
  /** How many pictures were checked, and how long that took. */
  pictures: number
  ms: number
}

export type Hint = 'good' | 'fast' | 'dark' | 'blurry'

/** What the recording screen shows, several times a second. */
export interface RecordingState {
  hint: Hint
  seconds: number
  /** How far along the usual way of a sweep the phone is, 0 to 1. */
  along: number
}

export type Progress =
  | { step: 'loading'; done: number; total: number }
  | { step: 'reading'; part: number }
  | {
      step: 'counting'
      picture: number
      of: number
      secondsLeft: number | null
      part: number
      preview: HTMLCanvasElement | null
    }
  | { step: 'checking' }

export type CounterProblem =
  | 'camera-blocked'
  | 'no-camera'
  | 'camera-did-not-start'
  | 'cannot-open-photo'
  | 'cannot-open-video'
  | 'model-did-not-load'
  | 'counting-failed'

export class CounterError extends Error {
  constructor(
    readonly problem: CounterProblem,
    options?: ErrorOptions,
  ) {
    super(problem, options)
    this.name = 'CounterError'
  }
}

export interface Recording {
  /** The camera has a wide (0.5x) lens that can be switched. */
  canGoWide: boolean
  wide: boolean
  /** Restarts the recording with the other lens. */
  setWide(wide: boolean): Promise<void>
  /** "Done" or "Take" was pressed. Also happens by itself after the longest time. */
  finish(): void
  /** Resolves when the recording is over. Hand it to `count`. Rejects with CounterError, or AbortError when stopped. */
  taken: Promise<Taken>
}

/** Pictures that are ready to be counted. Opaque to the screens. */
export interface Taken {
  readonly pictures: number
}

export interface Counter {
  /** Starts getting the model. Safe to call many times. */
  prepare(onProgress?: (p: Progress) => void): Promise<void>
  record(o: {
    mode: 'sweep' | 'picture'
    video: HTMLVideoElement
    signal: AbortSignal
    onState: (s: RecordingState) => void
  }): Promise<Recording>
  count(taken: Taken, o: { signal: AbortSignal; onProgress: (p: Progress) => void }): Promise<CountResult>
  countFile(file: File, o: { signal: AbortSignal; onProgress: (p: Progress) => void }): Promise<CountResult>
}
