import type { Detection } from './decode.ts'
import type { Detector } from './detector.ts'
import type { LookFor } from './messages.ts'
import { free, turned, type Turn } from './picture.ts'
import { Reporter } from './progress.ts'
import type { Source } from './source.ts'
import type { PathPoint } from './sweep/path.ts'
import type { Dot, Progress } from './types.ts'
import { checkStopped } from './wait.ts'

/** One picture of the count, turned the right way up. The big picture itself is opened when it is needed. */
export interface Point extends PathPoint {
  /** Its number in `source.shots`. */
  index: number
  sharp: number
}

/** What a way of counting finds. `dots` have places in `picture`. */
export interface Counted {
  picture: HTMLCanvasElement
  dots: Omit<Dot, 'id'>[]
  repeats: { x: number; y: number }[]
  pictures: number
  tooFast: boolean
}

/** The tools that every way of counting shares. It knows all big pictures, so that none is left in memory. */
export class Desk {
  private readonly pictures = new Set<HTMLCanvasElement>()
  readonly reporter: Reporter

  constructor(
    private readonly source: Source,
    readonly detector: Detector,
    readonly signal: AbortSignal,
    tell: (p: Progress) => void,
  ) {
    this.reporter = new Reporter(tell)
  }

  /** The big picture of a shot, turned the right way up. */
  async open(index: number, turn: Turn): Promise<HTMLCanvasElement> {
    const picture = await this.source.open(this.source.shots[index]!, this.signal)
    this.pictures.add(picture)
    checkStopped(this.signal)
    if (!turn) return picture
    const upright = turned(picture, turn)
    this.pictures.add(upright)
    this.close(picture)
    return upright
  }

  /** Also gives this one back at the end. */
  keep(picture: HTMLCanvasElement): void {
    this.pictures.add(picture)
  }

  look(picture: HTMLCanvasElement, look: LookFor): Promise<Detection[]> {
    return this.detector.find(picture, look, this.signal)
  }

  close(picture: HTMLCanvasElement): void {
    this.pictures.delete(picture)
    free(picture)
  }

  closeAll(except?: HTMLCanvasElement): void {
    for (const picture of this.pictures) if (picture !== except) free(picture)
    this.pictures.clear()
  }
}
