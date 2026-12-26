/** Pictures are compared as squares of this many points on each side. */
export const PATH_SIZE = 128
const N = PATH_SIZE

const cosine = new Float32Array(N / 2)
const sine = new Float32Array(N / 2)
/** Fades the borders out, because the two sides of a picture do not fit together. */
const fade = new Float32Array(N)
const reversed = new Uint8Array(N)
for (let i = 0; i < N / 2; i++) {
  cosine[i] = Math.cos((2 * Math.PI * i) / N)
  sine[i] = Math.sin((2 * Math.PI * i) / N)
}
for (let i = 0; i < N; i++) {
  fade[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1))
  let r = 0
  for (let bit = 0; bit < 7; bit++) r |= ((i >> bit) & 1) << (6 - bit)
  reversed[i] = r
}

/** A picture as waves (its Fourier transform): a moved picture has the same waves, only shifted. */
interface Waves {
  re: Float32Array
  im: Float32Array
}

function transformLine({ re, im }: Waves, start: number, stride: number, back: boolean): void {
  for (let i = 0; i < N; i++) {
    const j = reversed[i]!
    if (j <= i) continue
    const a = start + i * stride
    const b = start + j * stride
    const x = re[a]!
    const y = im[a]!
    re[a] = re[b]!
    im[a] = im[b]!
    re[b] = x
    im[b] = y
  }
  for (let length = 2; length <= N; length *= 2) {
    const half = length / 2
    const step = N / length
    for (let i = 0; i < N; i += length) {
      for (let k = 0; k < half; k++) {
        const c = cosine[k * step]!
        const s = back ? sine[k * step]! : -sine[k * step]!
        const a = start + (i + k) * stride
        const b = a + half * stride
        const x = re[b]! * c - im[b]! * s
        const y = re[b]! * s + im[b]! * c
        re[b] = re[a]! - x
        im[b] = im[a]! - y
        re[a]! += x
        im[a]! += y
      }
    }
  }
}

function transform(waves: Waves, back: boolean): void {
  for (let y = 0; y < N; y++) transformLine(waves, y * N, 1, back)
  for (let x = 0; x < N; x++) transformLine(waves, x, N, back)
}

function wavesOf(rgba: Uint8ClampedArray): Waves {
  const re = new Float32Array(N * N)
  let mean = 0
  for (let i = 0; i < N * N; i++) {
    mean += re[i] = 0.3 * rgba[4 * i]! + 0.59 * rgba[4 * i + 1]! + 0.11 * rgba[4 * i + 2]!
  }
  mean /= N * N
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) re[y * N + x] = (re[y * N + x]! - mean) * fade[x]! * fade[y]!
  }
  const waves = { re, im: new Float32Array(N * N) }
  transform(waves, false)
  return waves
}

/** How far the scene moved from `a` to `b`, in parts of the picture, and how sure that is (0 to 1). */
function shiftBetween(a: Waves, b: Waves): { dx: number; dy: number; sure: number } {
  const re = new Float32Array(N * N)
  const im = new Float32Array(N * N)
  for (let i = 0; i < N * N; i++) {
    const row = (i / N) | 0
    const fx = Math.min(i % N, N - (i % N))
    const fy = Math.min(row, N - row)
    const x = a.re[i]! * b.re[i]! + a.im[i]! * b.im[i]!
    const y = a.im[i]! * b.re[i]! - a.re[i]! * b.im[i]!
    const size = Math.hypot(x, y) || 1
    // Fine detail is mostly noise in a dim shed, so it counts less.
    const weight = Math.exp(-(fx * fx + fy * fy) / (2 * 22 * 22))
    re[i] = (x / size) * weight
    im[i] = (y / size) * weight
  }
  transform({ re, im }, true)

  let top = 0
  for (let i = 0; i < N * N; i++) if (re[i]! > re[top]!) top = i
  const X = top % N
  const Y = (top / N) | 0
  const at = (x: number, y: number) => re[((y + N) % N) * N + ((x + N) % N)]!
  // The true top lies between two points: take it from a curve through the best one and its neighbours.
  const between = (left: number, middle: number, right: number) => {
    const d = left - 2 * middle + right
    return d ? Math.max(-0.5, Math.min(0.5, (left - right) / (2 * d))) : 0
  }
  let near = 0
  for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) near += Math.max(0, at(X + x, Y + y))
  let all = 0
  for (let i = 0; i < N * N; i++) all += Math.max(0, re[i]!)

  const dx = X + between(at(X - 1, Y), re[top]!, at(X + 1, Y))
  const dy = Y + between(at(X, Y - 1), re[top]!, at(X, Y + 1))
  return { dx: (dx > N / 2 ? dx - N : dx) / N, dy: (dy > N / 2 ? dy - N : dy) / N, sure: near / all }
}

/** Where the camera was when a picture was taken, in picture widths and heights from the first one. */
export interface PathPoint {
  x: number
  y: number
  /** false: the picture could not be matched with the one before. */
  ok: boolean
}

/** Unrelated pictures score about 0.01, the same shed 0.05 or more. */
const SURE_ENOUGH = 0.035

/** Follows the camera. Compares with one fixed picture until it has moved a fifth of a picture, so errors do not add up. */
export class CameraPath {
  /** How many pictures could not be matched: there the phone moved too fast. */
  lost = 0
  private x = 0
  private y = 0
  private reference: { waves: Waves; x: number; y: number } | null = null
  private last: Waves | null = null

  /** rgba: the picture as PATH_SIZE by PATH_SIZE points. */
  add(rgba: Uint8ClampedArray): PathPoint {
    const waves = wavesOf(rgba)
    const { reference, last } = this
    this.last = waves
    if (!reference || !last) {
      this.reference = { waves, x: 0, y: 0 }
      return { x: 0, y: 0, ok: true }
    }
    let from: { x: number; y: number } = reference
    let shift = shiftBetween(reference.waves, waves)
    const fits = shift.sure >= SURE_ENOUGH
    if (!fits) {
      shift = shiftBetween(last, waves)
      from = { x: this.x, y: this.y }
    }
    const ok = shift.sure >= SURE_ENOUGH
    if (ok) {
      this.x = from.x + shift.dx
      this.y = from.y + shift.dy
    } else this.lost++
    if (!fits || Math.abs(shift.dx) > 0.2 || Math.abs(shift.dy) > 0.2) this.reference = { waves, x: this.x, y: this.y }
    return { x: this.x, y: this.y, ok }
  }
}
