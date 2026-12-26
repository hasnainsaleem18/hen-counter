import type { Box } from '../geometry.ts'

/** A small colour copy of a picture: three bytes (red, green, blue) for every point. */
export interface SmallCopy {
  w: number
  h: number
  rgb: Uint8Array
}

export interface Found {
  x: number
  y: number
  /** How alike the two places look: 1 is the same. */
  alike: number
}

/** A patch is a square of this many points on each side. */
export const PATCH = 12
export const PATCH_LENGTH = PATCH * PATCH * 3
/** A patch with fewer points, to look at many places quickly. */
const COARSE = 6
/** Marks a point of a patch that lies outside the picture. */
export const OUTSIDE = -1

/** Takes `size` by `size` points of the picture, spread evenly over the box around (cx, cy). All in points of the copy. */
export function samplePatch(
  copy: SmallCopy,
  cx: number,
  cy: number,
  boxWidth: number,
  boxHeight: number,
  size: number,
  out: Float32Array,
): Float32Array {
  const { w, h, rgb } = copy
  let k = 0
  for (let j = 0; j < size; j++) {
    const y = Math.round(cy + ((j + 0.5) / size - 0.5) * boxHeight)
    for (let i = 0; i < size; i++) {
      const x = Math.round(cx + ((i + 0.5) / size - 0.5) * boxWidth)
      if (x < 0 || y < 0 || x >= w || y >= h) {
        out[k++] = OUTSIDE
        out[k++] = OUTSIDE
        out[k++] = OUTSIDE
      } else {
        const o = 3 * (y * w + x)
        out[k++] = rgb[o]!
        out[k++] = rgb[o + 1]!
        out[k++] = rgb[o + 2]!
      }
    }
  }
  return out
}

/** How alike two patches are. Mostly the pattern counts, a different brightness takes a little off. -1: cannot be compared. */
export function likeness(a: Float32Array, b: Float32Array, length: number): number {
  let n = 0
  let sumA = 0
  let sumB = 0
  let sumAA = 0
  let sumBB = 0
  let sumAB = 0
  for (let i = 0; i < length; i++) {
    const x = a[i]!
    const y = b[i]!
    if (x < 0 || y < 0) continue
    n++
    sumA += x
    sumB += y
    sumAA += x * x
    sumBB += y * y
    sumAB += x * y
  }
  if (n < length * 0.4) return -1
  const spreadA = sumAA - (sumA * sumA) / n
  const spreadB = sumBB - (sumB * sumB) / n
  // A patch without any pattern is like every other one, so it says nothing.
  if (spreadA < n * 4 || spreadB < n * 4) return -1
  return (sumAB - (sumA * sumB) / n) / Math.sqrt(spreadA * spreadB) - Math.min(0.5, Math.abs(sumA - sumB) / n / 120)
}

const coarseLength = COARSE * COARSE * 3
const wantedCoarse = new Float32Array(coarseLength)
const triedCoarse = new Float32Array(coarseLength)
const wantedFine = new Float32Array(PATCH_LENGTH)
const triedFine = new Float32Array(PATCH_LENGTH)

/**
 * Finds the thing in `box` of picture `from` again in picture `to`.
 * Looks around (nearX, nearY), at most `reach` points away. `pull` is how much a far place loses against a near one.
 */
export function findAgain(
  from: SmallCopy,
  to: SmallCopy,
  box: Box,
  nearX: number,
  nearY: number,
  reach: number,
  pull: number,
): Found {
  const boxWidth = Math.max(8, box.w * from.w * 0.8)
  const boxHeight = Math.max(8, box.h * from.h * 0.8)
  samplePatch(from, box.x * from.w, box.y * from.h, boxWidth, boxHeight, COARSE, wantedCoarse)
  samplePatch(from, box.x * from.w, box.y * from.h, boxWidth, boxHeight, PATCH, wantedFine)
  let best = -9
  let x = nearX
  let y = nearY
  let alike = -1
  const look = (u: number, v: number, size: number, wanted: Float32Array, tried: Float32Array) => {
    const like = likeness(wanted, samplePatch(to, u, v, boxWidth, boxHeight, size, tried), wanted.length)
    const score = like - (pull * Math.hypot(u - nearX, v - nearY)) / reach
    if (score > best) {
      best = score
      x = u
      y = v
      alike = like
    }
  }

  // First everywhere with few points, then closer and closer around the best place with all of them.
  const stride = Math.max(2, Math.round(reach / 8))
  for (let j = -reach; j <= reach; j += stride) {
    for (let i = -reach; i <= reach; i += stride) look(nearX + i, nearY + j, COARSE, wantedCoarse, triedCoarse)
  }
  best = -9
  look(x, y, PATCH, wantedFine, triedFine)
  for (let s = Math.max(1, stride >> 1); s >= 1; s >>= 1) {
    const cx = x
    const cy = y
    for (let j = -s; j <= s; j += s) {
      for (let i = -s; i <= s; i += s) if (i || j) look(cx + i, cy + j, PATCH, wantedFine, triedFine)
    }
  }
  return { x: x / from.w, y: y / from.h, alike }
}
