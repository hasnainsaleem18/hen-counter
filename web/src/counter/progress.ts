import { copyOf, free } from './picture.ts'
import type { Progress } from './types.ts'

/** Says how far a count is and how long the rest takes, from how long the first pictures took. */
export class Pace {
  private at = 0
  private readonly started: number

  /** work: how much work each picture is, compared with the others. */
  constructor(
    private readonly work: number[],
    private readonly now: () => number = () => performance.now(),
  ) {
    this.started = now()
  }

  next(): void {
    this.at++
  }

  get picture(): number {
    return Math.min(this.at + 1, this.work.length)
  }

  get of(): number {
    return this.work.length
  }

  get part(): number {
    const { done, all } = this
    return all ? done / all : 1
  }

  /** null: too early to say. The first picture is always slow. */
  get secondsLeft(): number | null {
    if (this.at < 2) return null
    const { done, all } = this
    return Math.ceil((((this.now() - this.started) / done) * (all - done)) / 1000)
  }

  private get done(): number {
    return this.sum(this.work.slice(0, this.at))
  }

  private get all(): number {
    return this.sum(this.work)
  }

  private sum(list: number[]): number {
    return list.reduce((a, b) => a + b, 0)
  }
}

const PREVIEW_SIZE = 960

/** Tells the screen how far the count is, with a small copy of the picture that is being checked. */
export class Reporter {
  private shown: HTMLCanvasElement[] = []

  constructor(private readonly tell: (p: Progress) => void) {}

  counting(pace: Pace, picture: HTMLCanvasElement): void {
    const preview = copyOf(picture, picture.width, picture.height, PREVIEW_SIZE)
    this.shown.push(preview)
    // The screen may still show the last one for a moment, so only the one before that is given back.
    if (this.shown.length > 2) free(this.shown.shift()!)
    const { of, secondsLeft, part } = pace
    this.tell({ step: 'counting', picture: pace.picture, of, secondsLeft, part, preview })
  }

  checking(): void {
    this.tell({ step: 'checking' })
  }
}
