import { describe, expect, it } from 'vitest'
import { across, drawnSweep, type DrawnFrame } from '../testing/drawn-sweep.ts'
import { drawnHens, paintShed, type DrawnHen } from '../testing/drawn-shed.ts'
import { groupSweep, type Group } from './index.ts'

const hens = drawnHens()
const shed = paintShed(hens)

/** The hen that most marks of a group are on. */
function henOf(group: Group, frames: DrawnFrame[], truth: 'truth' | 'eggTruth' = 'truth'): number {
  const votes = new Map<number, number>()
  for (const [frame, index] of group.marks) {
    const id = frames[frame]![truth][index]!
    votes.set(id, (votes.get(id) ?? 0) + 1)
  }
  return [...votes].sort((a, b) => b[1] - a[1])[0]![0]
}

const sorted = (ids: number[]) => [...ids].sort((a, b) => a - b)

// Long enough for a busy laptop: each sweep is painted, filmed and followed for real.
const SLOW = { timeout: 120_000 }

describe('counting the hens of a sweep', SLOW, () => {
  it('has a shed full of hens to count', () => {
    expect(hens).toHaveLength(56)
  })

  it('counts every hen once, although marks are shaky, missing, double or on nothing', () => {
    const frames = drawnSweep(shed, hens, across(36))
    const found = groupSweep(frames).hens.map((g) => henOf(g, frames))
    expect(sorted(found)).toEqual(hens.map((_, id) => id))
  })

  it('does not count hens again when the phone swings back', () => {
    const frames = drawnSweep(shed, hens, [...across(34), ...across(22, 0.97, 0.45)])
    const found = groupSweep(frames).hens.map((g) => henOf(g, frames))
    expect(sorted(found)).toEqual(hens.map((_, id) => id))
  })

  it('does not count a hen again that walked away while the phone looked elsewhere', () => {
    const few = hens.filter((_, id) => id % 4 === 0)
    const walker = { x: 330, y: 420, w: 120, h: 100, colour: [90, 60, 200] } satisfies DrawnHen
    const walked = [...few, { ...walker, x: 800 }]
    const there = drawnSweep(paintShed([...few, walker]), [...few, walker], across(34))
    const back = drawnSweep(paintShed(walked), walked, across(22, 1, 0.45)).map((f) => ({
      ...f,
      x: f.x + there.at(-1)!.x,
    }))
    const frames = [...there, ...back]
    const found = groupSweep(frames).hens.map((g) => henOf(g, frames))
    expect(sorted(found)).toEqual(walked.map((_, id) => id))
  })

  it('keeps two hens that look the same and stand side by side apart', () => {
    const hen: DrawnHen = { x: 900, y: 300, w: 110, h: 90, colour: [247, 243, 234] }
    const pair = [hen, { ...hen, x: 955 }]
    const frames = drawnSweep(paintShed(pair), pair, across(36), { flaws: { missed: 0.35 } })
    expect(sorted(groupSweep(frames).hens.map((g) => henOf(g, frames)))).toEqual([0, 1])
  })

  it('says which hens it is not sure about', () => {
    const frames = drawnSweep(shed, hens, across(36))
    const faint = 20
    const unclear = frames.map((f) => ({
      ...f,
      hens: f.hens.map((mark, i) => (f.truth[i] === faint ? { ...mark, p: Math.min(mark.p, 0.55) } : mark)),
    }))
    const groups = groupSweep(unclear).hens
    expect(groups.find((g) => henOf(g, frames) === faint)?.sure).toBe(false)
    expect(groups.filter((g) => g.sure).length).toBeGreaterThan(hens.length * 0.8)
  })

  it('finds nothing in an empty shed', () => {
    const frames = drawnSweep(paintShed([]), [], across(16))
    expect(groupSweep(frames)).toEqual({ hens: [], eggs: [] })
    expect(groupSweep([])).toEqual({ hens: [], eggs: [] })
  })
})

describe('counting the eggs of a sweep', SLOW, () => {
  it('counts an egg once, however many pictures show it, and two eggs in one nest as two', () => {
    const eggs = [
      { x: 300, y: 540, w: 22, h: 16 },
      { x: 326, y: 541, w: 22, h: 16 },
      { x: 900, y: 550, w: 22, h: 16 },
      { x: 1500, y: 535, w: 22, h: 16 },
    ]
    const frames = drawnSweep(shed, hens, across(36), { eggs })
    expect(frames.reduce((n, f) => n + f.eggTruth.length, 0)).toBeGreaterThan(eggs.length)
    const found = groupSweep(frames).eggs.map((g) => henOf(g, frames, 'eggTruth'))
    expect(sorted(found)).toEqual([0, 1, 2, 3])
  })
})
