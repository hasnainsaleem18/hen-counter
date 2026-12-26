import { describe, expect, it } from 'vitest'
import type { CountResult, Dot } from '@/counter/types'
import { byHand, countReducer, eggsIn, hensIn, idle, unsureIn, type CountEvent, type CountState } from './machine'

const dot = (id: number, x: number, more: Partial<Dot> = {}): Dot => ({
  id,
  kind: 'hen',
  x,
  y: 0.5,
  w: 0.1,
  h: 0.2,
  sure: true,
  ...more,
})

const result = (
  dots: Dot[] = [dot(1, 0.1), dot(2, 0.5, { sure: false }), dot(3, 0.9, { sure: false }), dot(4, 0.4, { kind: 'egg' })],
): CountResult => ({
  picture: document.createElement('canvas'),
  dots,
  repeats: [{ x: 0.2, y: 0.2 }],
  tooFast: false,
  quality: 'good',
  pictures: 38,
  ms: 20_000,
})

const run = (state: CountState, ...events: CountEvent[]) => events.reduce(countReducer, state)
const file = new File(['x'], 'shed.mp4')
const counted = (r = result()) => run(idle, { do: 'count', job: { file } }, { do: 'counted', result: r })
const tallyOf = (state: CountState) => {
  if (state.step !== 'result' && state.step !== 'checking') throw new Error(`no result in ${state.step}`)
  return state.tally
}

describe('from start to result', () => {
  it('goes from the camera to the count to the result', () => {
    const preparing = run(idle, { do: 'start', mode: 'sweep' })
    expect(preparing).toEqual({ step: 'preparing', mode: 'sweep' })
    const now = { hint: 'good', seconds: 3, along: 0.2 } as const
    const recording = run(preparing, { do: 'camera-ready' }, { do: 'seen', now })
    expect(recording).toEqual({ step: 'recording', mode: 'sweep', now })
    const counting = run(recording, { do: 'count', job: { taken: { pictures: 38 } } })
    expect(counting).toMatchObject({ step: 'counting', progress: null })
    const progress = { step: 'reading', part: 0.4 } as const
    expect(run(counting, { do: 'progress', progress })).toMatchObject({ progress })
    expect(run(counting, { do: 'counted', result: result() })).toMatchObject({ step: 'result', fresh: true, past: [] })
  })

  it('ignores news from a camera or a count that was stopped', () => {
    const now = { hint: 'good', seconds: 3, along: 0.2 } as const
    expect(run(idle, { do: 'seen', now })).toBe(idle)
    expect(run(idle, { do: 'camera-ready' })).toBe(idle)
    expect(run(idle, { do: 'progress', progress: { step: 'checking' } })).toBe(idle)
    expect(run(idle, { do: 'counted', result: result() })).toBe(idle)
    expect(run(idle, { do: 'failed', problem: 'counting-failed', again: { mode: 'sweep' } })).toBe(idle)
  })

  it('keeps what is needed to try again after a problem', () => {
    const job = { taken: { pictures: 38 } }
    const state = run(idle, { do: 'count', job }, { do: 'failed', problem: 'model-did-not-load', again: job })
    expect(state).toEqual({ step: 'problem', problem: 'model-did-not-load', again: job })
    expect(run(state, { do: 'count', job })).toMatchObject({ step: 'counting', job })
    expect(run(state, { do: 'close' })).toBe(idle)
  })
})

describe('the numbers of a result', () => {
  it('counts hens it was not sure about, and eggs apart', () => {
    const tally = tallyOf(counted())
    expect(hensIn(tally)).toBe(3)
    expect(eggsIn(tally)).toBe(1)
    expect(unsureIn(tally)).toHaveLength(2)
    expect(byHand(tally)).toBe(0)
  })

  it('adds a hen or an egg at a place, as something added by hand', () => {
    const tally = tallyOf(
      run(counted(), { do: 'add', kind: 'hen', x: 0.3, y: 0.4 }, { do: 'add', kind: 'egg', x: 0.3, y: 0.9 }),
    )
    expect(hensIn(tally)).toBe(4)
    expect(eggsIn(tally)).toBe(2)
    expect(byHand(tally)).toBe(1)
    expect(new Set(tally.marks.map((mark) => mark.id)).size).toBe(tally.marks.length)
  })

  it('takes away what is not a hen', () => {
    expect(hensIn(tallyOf(run(counted(), { do: 'change', id: 1, to: 'nothing' })))).toBe(2)
  })

  it('turns a hen into an egg and an egg into a hen', () => {
    const tally = tallyOf(run(counted(), { do: 'change', id: 2, to: 'egg' }))
    expect(hensIn(tally)).toBe(2)
    expect(eggsIn(tally)).toBe(2)
    expect(unsureIn(tally)).toHaveLength(1)
    expect(hensIn(tallyOf(run(counted(), { do: 'change', id: 4, to: 'hen' })))).toBe(4)
  })

  it('shows a hen that was already counted as a ring', () => {
    const tally = tallyOf(run(counted(), { do: 'change', id: 3, to: 'repeat' }))
    expect(hensIn(tally)).toBe(2)
    expect(tally.rings).toEqual([
      { x: 0.2, y: 0.2 },
      { x: 0.9, y: 0.5 },
    ])
  })

  it('counts hidden hens and eggs with plus and minus, never below nothing', () => {
    const more = run(counted(), { do: 'hidden', by: 1 }, { do: 'hidden', by: 1 }, { do: 'eggs', by: 1 })
    expect(hensIn(tallyOf(more))).toBe(5)
    expect(byHand(tallyOf(more))).toBe(2)
    expect(eggsIn(tallyOf(more))).toBe(2)
    const none = run(counted(), { do: 'hidden', by: -1 }, { do: 'eggs', by: -1 }, { do: 'eggs', by: -1 })
    expect(hensIn(tallyOf(none))).toBe(3)
    expect(eggsIn(tallyOf(none))).toBe(0)
    expect(eggsIn(tallyOf(run(none, { do: 'eggs', by: 1 })))).toBe(1)
    const takenAway = run(none, { do: 'change', id: 4, to: 'nothing' }, { do: 'eggs', by: 1 })
    expect(eggsIn(tallyOf(takenAway))).toBe(1)
  })

  it('undoes one change at a time, back to what was counted', () => {
    const before = counted()
    const after = run(before, { do: 'change', id: 1, to: 'nothing' }, { do: 'hidden', by: 1 })
    expect(hensIn(tallyOf(run(after, { do: 'undo' })))).toBe(2)
    const back = run(after, { do: 'undo' }, { do: 'undo' })
    expect(tallyOf(back)).toBe(tallyOf(before))
    expect(run(back, { do: 'undo' })).toBe(back)
  })

  it('shows the dots one after another only the first time', () => {
    expect(run(counted(), { do: 'hidden', by: 1 })).toMatchObject({ fresh: false })
    expect(run(counted(), { do: 'check' }, { do: 'back' })).toMatchObject({ step: 'result', fresh: false })
  })
})

describe('checking the ones it was not sure about', () => {
  it('goes through them from left to right and comes back', () => {
    const checking = run(counted(), { do: 'check' })
    expect(checking).toMatchObject({ step: 'checking', queue: [2, 3], at: 0 })
    const second = run(checking, { do: 'answer', to: 'hen' })
    expect(second).toMatchObject({ step: 'checking', at: 1 })
    expect(unsureIn(tallyOf(second))).toHaveLength(1)
    const done = run(second, { do: 'answer', to: 'nothing' })
    expect(done.step).toBe('result')
    expect(hensIn(tallyOf(done))).toBe(2)
    expect(unsureIn(tallyOf(done))).toHaveLength(0)
  })

  it('undo goes back to the question before, not further', () => {
    const changed = run(counted(), { do: 'hidden', by: 1 }, { do: 'check' })
    expect(run(changed, { do: 'undo' })).toBe(changed)
    const back = run(changed, { do: 'answer', to: 'nothing' }, { do: 'undo' })
    expect(back).toMatchObject({ step: 'checking', at: 0 })
    expect(hensIn(tallyOf(back))).toBe(4)
  })

  it('does not start when it was sure about all of them', () => {
    const sure = counted(result([dot(1, 0.1)]))
    expect(run(sure, { do: 'check' })).toBe(sure)
  })
})
