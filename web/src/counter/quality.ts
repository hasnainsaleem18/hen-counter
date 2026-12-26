export interface Look {
  /** How much fine detail there is, whatever the light. */
  sharp: number
  /** Mean brightness, 0 to 255. */
  brightness: number
}

/** Measures a small copy of a picture. rgba: four bytes a point. */
export function measure(rgba: Uint8ClampedArray, w: number, h: number): Look {
  const grey = new Float32Array(w * h)
  let total = 0
  for (let i = 0; i < w * h; i++) {
    total += grey[i] = 0.3 * rgba[4 * i]! + 0.59 * rgba[4 * i + 1]! + 0.11 * rgba[4 * i + 2]!
  }
  let detail = 0
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      const edge = 4 * grey[i]! - grey[i - 1]! - grey[i + 1]! - grey[i - w]! - grey[i + w]!
      detail += edge * edge
    }
  }
  return { sharp: detail / ((total * total) / (w * h) + 1), brightness: total / (w * h) }
}

export type Quality = 'good' | 'dark' | 'blurry'

// Chosen by testing: good recordings, also from the evening, stay well above these limits, in the best picture of every
// second. The same recordings made a quarter as bright, or a little blurred, stay below them.
const DARK = 50
const BLURRY = 0.006
/** Compared with the good pictures of the same recording: in one second, and in a picture that was kept. */
const BLURRY_BESIDE_OWN = 0.15
const BLURRY_KEPT_BESIDE_OWN = 0.12

function atPart(values: number[], part: number): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(part * sorted.length))] ?? 0
}

const ownGood = (sharps: number[]) => atPart(sharps, 0.75)

/** The quality of all pictures of a count together. */
export function judge(looks: Look[]): Quality {
  if (!looks.length) return 'good'
  const lights = looks.map((l) => l.brightness)
  const sharps = looks.map((l) => l.sharp)
  if (atPart(lights, 0.5) < DARK) return 'dark'
  if (atPart(sharps, 0.5) < BLURRY) return 'blurry'
  const limit = BLURRY_KEPT_BESIDE_OWN * ownGood(sharps)
  return sharps.filter((s) => s < limit).length > sharps.length / 3 ? 'blurry' : 'good'
}

/** Says while recording if the last second was too dark or not sharp. One bad picture is not worth a warning. */
export class QualityWatch {
  private readonly sharps: number[] = []
  private recent: Look[] = []

  /** rate: how many pictures make one second. */
  constructor(private readonly rate: number) {}

  add(look: Look): Quality {
    this.sharps.push(look.sharp)
    this.recent = [...this.recent, look].slice(-this.rate)
    // A camera that was just opened needs a moment to get used to the light.
    if (this.recent.length < this.rate) return 'good'
    if (Math.max(...this.recent.map((l) => l.brightness)) < DARK) return 'dark'
    const best = Math.max(...this.recent.map((l) => l.sharp))
    return best < Math.max(BLURRY, BLURRY_BESIDE_OWN * ownGood(this.sharps)) ? 'blurry' : 'good'
  }
}
