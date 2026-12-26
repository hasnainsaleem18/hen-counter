import { PHOTO_SIZE } from './config.ts'
import { copyOf, free } from './picture.ts'
import type { Shot } from './source.ts'

/** Holds the big pictures of a recording. */
export class KeptPictures {
  private readonly held = new Map<Shot, HTMLCanvasElement | Blob>()

  hold(shot: Shot, picture: HTMLCanvasElement): void {
    this.held.set(shot, picture)
  }

  drop(shot: Shot): void {
    const picture = this.held.get(shot)
    if (picture instanceof HTMLCanvasElement) free(picture)
    this.held.delete(shot)
  }

  /** Turns a finished picture into a JPEG, so that a long recording does not fill the memory of the phone. */
  pack(shot: Shot): void {
    const picture = this.held.get(shot)
    if (!(picture instanceof HTMLCanvasElement)) return
    picture.toBlob(
      (jpeg) => {
        if (!jpeg || this.held.get(shot) !== picture) return
        this.held.set(shot, jpeg)
        free(picture)
      },
      'image/jpeg',
      0.93,
    )
  }

  /** Gives a copy that the caller frees. */
  async open(shot: Shot): Promise<HTMLCanvasElement> {
    const picture = this.held.get(shot)
    if (!picture) throw new Error('This picture was not kept')
    if (picture instanceof HTMLCanvasElement) return copyOf(picture, picture.width, picture.height, Infinity)
    const bitmap = await createImageBitmap(picture)
    try {
      return copyOf(bitmap, bitmap.width, bitmap.height, PHOTO_SIZE)
    } finally {
      bitmap.close()
    }
  }

  keepOnly(shots: Shot[]): void {
    const wanted = new Set(shots)
    for (const shot of [...this.held.keys()]) if (!wanted.has(shot)) this.drop(shot)
  }

  close(): void {
    this.keepOnly([])
  }
}
