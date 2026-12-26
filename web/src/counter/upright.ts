import { UPRIGHT_SIZE } from './config.ts'
import type { Detection } from './decode.ts'
import { turned, free, type Turn } from './picture.ts'
import type { PathPoint } from './sweep/path.ts'
import type { SmallCopy } from './track/index.ts'

/**
 * When the phone's rotation is locked, a video that was held sideways arrives lying on its side.
 * The right way up is the one that shows hens.
 */
const TRIED: Turn[] = [0, 1, 3]

/** One or two sharp pictures from the middle of the recording: enough to see which way is up. */
export function chooseSamples<T extends { sharp: number }>(shots: T[]): T[] {
  const n = shots.length
  if (n <= 5) return shots.slice(n >> 1, (n >> 1) + 1)
  const sharpest = (from: number, to: number) => {
    const first = Math.floor(n * from)
    return shots.slice(first, Math.max(first + 1, Math.floor(n * to))).reduce((a, b) => (b.sharp > a.sharp ? b : a))
  }
  return [...new Set([sharpest(0.2, 0.5), sharpest(0.5, 0.8)])]
}

/** scores: how many hens were seen, and how clearly, for each turn. Without a clear winner the picture stays as it is. */
export function bestTurn(scores: Record<Turn, number>): Turn {
  const turn = scores[1] > scores[3] ? 1 : 3
  return scores[turn] > scores[0] * 1.25 + 0.5 ? turn : 0
}

export async function findTurn(
  samples: HTMLCanvasElement[],
  look: (picture: HTMLCanvasElement, size: number) => Promise<Detection[]>,
): Promise<Turn> {
  const scores: Record<Turn, number> = { 0: 0, 1: 0, 2: 0, 3: 0 }
  for (const sample of samples) {
    for (const turn of TRIED) {
      const picture = turn ? turned(sample, turn) : sample
      try {
        const found = await look(picture, UPRIGHT_SIZE)
        scores[turn] += found.reduce((sum, d) => sum + (d.kind === 'hen' && d.p > 0.3 ? d.p : 0), 0)
      } finally {
        if (turn) free(picture)
      }
    }
  }
  return bestTurn(scores)
}

/** Where the camera was, seen in the turned picture. */
export function turnPoint<T extends PathPoint>(point: T, turn: Turn): T {
  if (turn === 1) return { ...point, x: -point.y, y: point.x }
  if (turn === 3) return { ...point, x: point.y, y: -point.x }
  return point
}

/** The small colour copy, turned like the big picture. */
export function turnCopy(copy: SmallCopy, turn: Turn): SmallCopy {
  if (!turn) return copy
  const { w, h, rgb } = copy
  const out = new Uint8Array(rgb.length)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = 3 * (y * w + x)
      const j = 3 * (turn === 1 ? x * h + h - 1 - y : (w - 1 - x) * h + y)
      out[j] = rgb[i]!
      out[j + 1] = rgb[i + 1]!
      out[j + 2] = rgb[i + 2]!
    }
  }
  return { w: h, h: w, rgb: out }
}
