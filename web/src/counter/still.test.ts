import { describe, expect, it } from 'vitest'
import type { Detection } from './decode.ts'
import { combine } from './still.ts'

const hens = (n: number): Detection[] =>
  Array.from({ length: n }, (_, i) => ({ kind: 'hen', p: 0.9, sure: true, x: i / 100, y: 0.5, w: 0.05, h: 0.05 }))
const egg = (x: number, sure = false): Detection => ({ kind: 'egg', p: 0.5, sure, x, y: 0.8, w: 0.02, h: 0.02 })
const count = (dots: Detection[], kind: Detection['kind']) => dots.filter((d) => d.kind === kind).length

describe('a few pictures of the same place', () => {
  it('takes the upper quarter, not the one lucky picture', () => {
    const { best, dots } = combine([hens(50), hens(56), hens(54), hens(53), hens(55)])
    expect(best).toBe(4)
    expect(count(dots, 'hen')).toBe(55)
  })

  it('takes the middle one of three', () => {
    expect(combine([hens(12), hens(10), hens(11)]).best).toBe(2)
  })

  it('takes the picture with the most hens when the camera moved', () => {
    expect(combine([hens(10), hens(30), hens(20)]).best).toBe(1)
  })

  it('counts an egg once, and only when a third of the pictures show it', () => {
    const pictures = [
      [...hens(5), egg(0.2)],
      [...hens(5), egg(0.205, true)],
      [...hens(5), egg(0.2), egg(0.7)],
      hens(5),
      hens(5),
      hens(5),
    ]
    const eggs = combine(pictures).dots.filter((d) => d.kind === 'egg')
    expect(eggs).toHaveLength(1)
    expect(eggs[0]!.sure).toBe(true)
  })

  it('puts the dot where the egg is in the picture that is shown', () => {
    const { best, dots } = combine([
      [...hens(3), egg(0.2)],
      [...hens(3), egg(0.21)],
      [...hens(3), egg(0.205)],
    ])
    expect(dots.find((d) => d.kind === 'egg')!.x).toBe([0.2, 0.21, 0.205][best])
  })

  it('works with one picture and with an empty shed', () => {
    expect(combine([hens(4)]).dots).toHaveLength(4)
    expect(combine([[], [], []]).dots).toEqual([])
  })
})
