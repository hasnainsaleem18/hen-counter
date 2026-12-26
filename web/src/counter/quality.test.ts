import { describe, expect, it } from 'vitest'
import { judge, measure, QualityWatch, type Look } from './quality.ts'
import { drawnHens, film, paintShed, randomFrom, toRgba } from './testing/drawn-shed.ts'

const shed = paintShed(drawnHens())
const copy = film(shed, { x: 600, y: 300, w: 760, h: 570 }, 480, 360)

/** Every point becomes the mean of its surroundings: a lens that is dirty or not in focus. */
function blur(rgba: Uint8ClampedArray, w: number, h: number, r: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba.length)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      for (let c = 0; c < 4; c++) {
        let sum = 0
        let n = 0
        for (let v = Math.max(0, y - r); v <= Math.min(h - 1, y + r); v++) {
          for (let u = Math.max(0, x - r); u <= Math.min(w - 1, x + r); u++) {
            sum += rgba[4 * (v * w + u) + c]!
            n++
          }
        }
        out[4 * (y * w + x) + c] = sum / n
      }
    }
  }
  return out
}

const plain = measure(toRgba(copy), 480, 360)
const dark = measure(
  toRgba(copy, (v) => v * 0.25),
  480,
  360,
)
const blurry = measure(blur(toRgba(copy), 480, 360, 3), 480, 360)

/** The same look again and again, a little different each time. */
function many(look: Look, n: number, seed = 3): Look[] {
  const random = randomFrom(seed)
  return Array.from({ length: n }, () => ({
    sharp: look.sharp * (0.5 + random()),
    brightness: look.brightness * (0.9 + 0.2 * random()),
  }))
}

const watchAll = (looks: Look[]) => {
  const watch = new QualityWatch(8)
  return looks.map((look) => watch.add(look))
}

describe('measuring a picture', () => {
  it('sees less light in a dark copy, but the same sharpness', () => {
    expect(dark.brightness).toBeCloseTo(plain.brightness / 4, 0)
    expect(dark.sharp / plain.sharp).toBeGreaterThan(0.8)
    expect(dark.sharp / plain.sharp).toBeLessThan(1.2)
  })

  it('sees much less detail in a blurred copy', () => {
    expect(blurry.sharp).toBeLessThan(plain.sharp / 20)
    expect(blurry.brightness).toBeCloseTo(plain.brightness, 0)
  })
})

describe('the warning while recording', () => {
  it('says nothing about a good recording', () => {
    expect(new Set(watchAll(many(plain, 80)))).toEqual(new Set(['good']))
  })

  it('says so when it is dark or blurry the whole time', () => {
    expect(watchAll(many(dark, 20)).at(-1)).toBe('dark')
    expect(watchAll(many({ ...plain, sharp: 0.002 }, 20)).at(-1)).toBe('blurry')
  })

  it('compares with the good pictures of the same recording', () => {
    const said = watchAll([...many(plain, 40), ...many(blurry, 10)])
    expect(said[39]).toBe('good')
    // One bad picture is nothing, a whole second is.
    expect(said[41]).toBe('good')
    expect(said.at(-1)).toBe('blurry')
  })

  it('gives the camera a second to get used to the light', () => {
    expect(watchAll(many(dark, 7))).toEqual(Array(7).fill('good'))
  })
})

describe('the quality of a whole count', () => {
  it('is good, dark or blurry', () => {
    expect(judge(many(plain, 30))).toBe('good')
    expect(judge(many(dark, 30))).toBe('dark')
    expect(judge(many({ ...plain, sharp: 0.002 }, 30))).toBe('blurry')
    expect(judge([])).toBe('good')
  })

  it('is blurry when more than a third of the pictures are', () => {
    expect(judge([...many(plain, 27), ...many(blurry, 3)])).toBe('good')
    expect(judge([...many(plain, 15), ...many(blurry, 15)])).toBe('blurry')
  })
})
