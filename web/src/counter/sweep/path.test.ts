import { expect, it } from 'vitest'
import { drawnHens, film, paintShed, toRgba } from '../testing/drawn-shed.ts'
import { CameraPath, PATH_SIZE } from './path.ts'

const shed = paintShed(drawnHens())
const look = (x: number, y = 300) => toRgba(film(shed, { x, y, w: 720, h: 540 }, PATH_SIZE, PATH_SIZE))

it('follows the phone from one side to the other, also up and down', () => {
  const path = new CameraPath()
  const places = Array.from({ length: 25 }, (_, i) => ({ x: 380 + i * 40, y: 300 + 20 * Math.sin(i / 3) }))
  const found = places.map(({ x, y }) => path.add(look(x, y)))
  expect(found[0]).toEqual({ x: 0, y: 0, ok: true })
  found.forEach((p, i) => {
    expect(p.ok).toBe(true)
    expect(p.x).toBeCloseTo((places[i]!.x - 380) / 720, 1)
    expect(p.y).toBeCloseTo((places[i]!.y - 300) / 540, 1)
  })
  // Small errors do not add up over the whole way.
  expect(Math.abs(found.at(-1)!.x - (24 * 40) / 720)).toBeLessThan(0.02)
  expect(path.lost).toBe(0)
})

it('notices a jump that it cannot follow, and goes on after it', () => {
  const path = new CameraPath()
  path.add(look(380))
  path.add(look(400))
  expect(path.add(look(1350)).ok).toBe(false)
  expect(path.lost).toBe(1)
  const after = path.add(look(1370))
  expect(after.ok).toBe(true)
  expect(path.lost).toBe(1)
})
