import { PHOTO_SIZE } from './config.ts'
import { SmallCopies } from './follower.ts'
import { KeptPictures } from './kept-pictures.ts'
import { copyPart, type Part } from './picture.ts'
import type { Shot, Source } from './source.ts'
import { CounterError } from './types.ts'
import { checkStopped, orStopped } from './wait.ts'

/** A photo with a longer side than this many times the shorter one is a panorama: it is checked piece by piece. */
const PANORAMA = 2.1
/** Length of a piece, in short sides, and how far the next piece starts after it, in pieces. */
const PIECE = 1.5
const PIECE_STEP = 0.55
/** One photo is kept larger than it is checked, because it is also the picture that is shown. */
const SINGLE_SIZE = 1600

interface Piece {
  part: Part
  /** Where it lies, in pieces. */
  x: number
  y: number
}

/** The pieces of a photo of w by h points. */
export function cutPhoto(w: number, h: number): Piece[] {
  const long = Math.max(w, h)
  const short = Math.min(w, h)
  if (long / short <= PANORAMA) return [{ part: { x: 0, y: 0, w, h }, x: 0, y: 0 }]
  const length = short * PIECE
  const count = Math.ceil((long - length) / (length * PIECE_STEP)) + 1
  return Array.from({ length: count }, (_, i) => {
    const start = (i * (long - length)) / (count - 1)
    return w > h
      ? { part: { x: start, y: 0, w: length, h }, x: start / length, y: 0 }
      : { part: { x: 0, y: start, w, h: length }, x: 0, y: start / length }
  })
}

export async function openPhoto(url: string, signal: AbortSignal): Promise<Source> {
  const image = new Image()
  image.src = url
  const pictures = new KeptPictures()
  try {
    await orStopped(image.decode(), signal)
    const pieces = cutPhoto(image.naturalWidth, image.naturalHeight)
    const copies = new SmallCopies()
    const shots = pieces.map(({ part, x, y }): Shot => {
      const picture = copyPart(image, part, pieces.length > 1 ? PHOTO_SIZE : SINGLE_SIZE)
      const { copy, sharp, brightness } = copies.take(picture, picture.width, picture.height)
      const shot = { x, y, ok: true, t: 0, sharp, brightness, copy }
      pictures.hold(shot, picture)
      return shot
    })
    return {
      kind: 'photo',
      shots,
      pictures: shots.length,
      lost: 0,
      open: (shot) => pictures.open(shot),
      close: () => pictures.close(),
    }
  } catch (problem) {
    pictures.close()
    checkStopped(signal)
    throw new CounterError('cannot-open-photo', { cause: problem })
  }
}
