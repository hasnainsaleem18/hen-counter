import { createCounter } from '@/counter'
import { CounterError, type Counter, type CounterProblem } from '@/counter/types'

let shared: Counter | undefined

/** One counter for as long as the app is open, so that the model is loaded only once. */
export const theCounter = (): Counter => (shared ??= createCounter())

export const problemIn = (error: unknown, otherwise: CounterProblem): CounterProblem =>
  error instanceof CounterError ? error.problem : otherwise
