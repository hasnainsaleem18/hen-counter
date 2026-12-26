import { KEEP_EVERY_MOVE, KEEP_EVERY_SECONDS } from './config.ts'

interface Taken {
  x: number
  y: number
  /** Seconds since the start. */
  t: number
  sharp: number
}

/**
 * Keeps few pictures: the sharpest one for every small piece of the camera's way,
 * and a new piece after some time, because hens move too.
 */
export class Pick<T extends Taken> {
  /** Finished pieces. */
  readonly kept: T[] = []
  private way = 0
  private pieceStart = 0
  private pieceTime = 0
  private current: T | null = null
  private last: T | null = null

  /** Gives back the picture that is not needed any more, if there is one. It can be `next` itself. */
  add(next: T): T | null {
    if (this.last) this.way += Math.hypot(next.x - this.last.x, next.y - this.last.y)
    this.last = next
    if (
      this.current &&
      (this.way - this.pieceStart >= KEEP_EVERY_MOVE || next.t - this.pieceTime >= KEEP_EVERY_SECONDS - 0.01)
    ) {
      this.kept.push(this.current)
      this.current = null
      this.pieceStart = this.way
    }
    if (!this.current) {
      this.current = next
      this.pieceTime = next.t
      return null
    }
    if (next.sharp <= this.current.sharp) return next
    const old = this.current
    this.current = next
    return old
  }

  /** All pictures. If there are too many for a phone, of two neighbours the sharper one stays. */
  end(most = Infinity): T[] {
    if (this.current) this.kept.push(this.current)
    this.current = null
    let list = [...this.kept]
    while (list.length > most) {
      list = list.flatMap((p, i) => {
        if (i % 2) return []
        const next = list[i + 1]
        return next && next.sharp > p.sharp ? next : p
      })
    }
    return list
  }
}
