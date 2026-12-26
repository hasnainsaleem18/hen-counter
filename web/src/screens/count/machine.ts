import type { CounterProblem, CountResult, Dot, Kind, Progress, RecordingState, Taken } from '@/counter/types'

export type Mode = 'sweep' | 'picture'

/** Something that can be counted: what the camera took, or a file. */
export type Job = { taken: Taken } | { file: File }

/** A dot on the result picture. added: put there by the person. */
export interface Mark extends Dot {
  added: boolean
}

export interface Place {
  x: number
  y: number
}

/** What the person sees and corrects. The numbers are worked out from it. */
export interface Tally {
  marks: Mark[]
  /** Hens seen a second time, not counted. */
  rings: Place[]
  /** Hens the person sees that are not in the picture. */
  hidden: number
  /** Added to the eggs in the picture. Can be negative. */
  moreEggs: number
}

interface Finished {
  result: CountResult
  tally: Tally
  /** The tally before each change, oldest first. */
  past: Tally[]
}

export type CountState =
  | { step: 'idle' }
  | { step: 'preparing'; mode: Mode }
  | { step: 'recording'; mode: Mode; now: RecordingState | null }
  | { step: 'counting'; job: Job; progress: Progress | null }
  /** fresh: just counted, so the dots appear one after another. */
  | ({ step: 'result'; fresh: boolean } & Finished)
  /** firstPast: how many changes there were before the first question. */
  | ({ step: 'checking'; queue: number[]; at: number; firstPast: number } & Finished)
  | { step: 'problem'; problem: CounterProblem; again: { mode: Mode } | Job }

export type Answer = Kind | 'repeat' | 'nothing'

export type CountEvent =
  | { do: 'start'; mode: Mode }
  | { do: 'camera-ready' }
  | { do: 'seen'; now: RecordingState }
  | { do: 'count'; job: Job }
  | { do: 'progress'; progress: Progress }
  | { do: 'counted'; result: CountResult }
  | { do: 'failed'; problem: CounterProblem; again: { mode: Mode } | Job }
  | { do: 'close' }
  | { do: 'add'; kind: Kind; x: number; y: number }
  | { do: 'change'; id: number; to: Answer }
  | { do: 'hidden'; by: 1 | -1 }
  | { do: 'eggs'; by: 1 | -1 }
  | { do: 'undo' }
  | { do: 'check' }
  | { do: 'answer'; to: Answer }
  | { do: 'back' }

export const idle: CountState = { step: 'idle' }

const marked = (tally: Tally, kind: Kind) => tally.marks.filter((mark) => mark.kind === kind)

export const hensIn = (tally: Tally) => marked(tally, 'hen').length + tally.hidden
export const eggsIn = (tally: Tally) => Math.max(0, marked(tally, 'egg').length + tally.moreEggs)
/** How many of the hens the person added. */
export const byHand = (tally: Tally) => marked(tally, 'hen').filter((mark) => mark.added).length + tally.hidden
/** Those to check, from left to right. */
export const unsureIn = (tally: Tally) => tally.marks.filter((mark) => !mark.sure).sort((a, b) => a.x - b.x)

function add(tally: Tally, kind: Kind, x: number, y: number): Tally {
  const id = Math.max(0, ...tally.marks.map((mark) => mark.id)) + 1
  return { ...tally, marks: [...tally.marks, { id, kind, x, y, w: 0, h: 0, sure: true, added: true }] }
}

function change(tally: Tally, id: number, to: Answer): Tally {
  const mark = tally.marks.find((one) => one.id === id)
  if (!mark) return tally
  if (to === 'hen' || to === 'egg') {
    return { ...tally, marks: tally.marks.map((one) => (one.id === id ? { ...one, kind: to, sure: true } : one)) }
  }
  const marks = tally.marks.filter((one) => one.id !== id)
  return to === 'repeat' ? { ...tally, marks, rings: [...tally.rings, { x: mark.x, y: mark.y }] } : { ...tally, marks }
}

/** The changes a person can make to a result. The same tally back means that nothing changed. */
function correct(tally: Tally, event: CountEvent): Tally {
  switch (event.do) {
    case 'add':
      return add(tally, event.kind, event.x, event.y)
    case 'change':
      return change(tally, event.id, event.to)
    case 'hidden':
      return tally.hidden + event.by < 0 ? tally : { ...tally, hidden: tally.hidden + event.by }
    case 'eggs':
      return eggsIn(tally) + event.by < 0
        ? tally
        : { ...tally, moreEggs: eggsIn(tally) + event.by - marked(tally, 'egg').length }
    default:
      return tally
  }
}

type Result = Extract<CountState, { step: 'result' }>
type Checking = Extract<CountState, { step: 'checking' }>

function onResult(state: Result, event: CountEvent): CountState {
  if (event.do === 'check') {
    const queue = unsureIn(state.tally).map((mark) => mark.id)
    if (queue.length === 0) return state
    const { result, tally, past } = state
    return { step: 'checking', queue, at: 0, firstPast: past.length, result, tally, past }
  }
  if (event.do === 'undo') {
    const tally = state.past.at(-1)
    return tally ? { ...state, fresh: false, tally, past: state.past.slice(0, -1) } : state
  }
  const tally = correct(state.tally, event)
  return tally === state.tally ? state : { ...state, fresh: false, tally, past: [...state.past, state.tally] }
}

const backToResult = ({ result, tally, past }: Finished): CountState => ({
  step: 'result',
  fresh: false,
  result,
  tally,
  past,
})

function onChecking(state: Checking, event: CountEvent): CountState {
  if (event.do === 'back') return backToResult(state)
  if (event.do === 'undo') {
    const tally = state.past.at(-1)
    if (!tally || state.past.length === state.firstPast) return state
    return { ...state, at: state.at - 1, tally, past: state.past.slice(0, -1) }
  }
  const id = state.queue[state.at]
  if (event.do !== 'answer' || id === undefined) return state
  const next = {
    ...state,
    at: state.at + 1,
    tally: change(state.tally, id, event.to),
    past: [...state.past, state.tally],
  }
  return next.at < state.queue.length ? next : backToResult(next)
}

/** Counting from the first tap to the result. News that does not fit the step comes from something stopped: ignored. */
export function countReducer(state: CountState, event: CountEvent): CountState {
  switch (event.do) {
    case 'close':
      return idle
    case 'start':
      return { step: 'preparing', mode: event.mode }
    case 'count':
      return { step: 'counting', job: event.job, progress: null }
    case 'camera-ready':
      return state.step === 'preparing' ? { step: 'recording', mode: state.mode, now: null } : state
    case 'seen':
      return state.step === 'recording' ? { ...state, now: event.now } : state
    case 'progress':
      return state.step === 'counting' ? { ...state, progress: event.progress } : state
    case 'counted': {
      if (state.step !== 'counting') return state
      const { dots, repeats } = event.result
      const tally = { marks: dots.map((dot) => ({ ...dot, added: false })), rings: repeats, hidden: 0, moreEggs: 0 }
      return { step: 'result', fresh: true, result: event.result, tally, past: [] }
    }
    case 'failed':
      return state.step === 'preparing' || state.step === 'recording' || state.step === 'counting'
        ? { step: 'problem', problem: event.problem, again: event.again }
        : state
  }
  if (state.step === 'result') return onResult(state, event)
  if (state.step === 'checking') return onChecking(state, event)
  return state
}
