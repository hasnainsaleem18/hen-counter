/** Tells Sentry when something in the app is broken, so that the makers get an email. docs/contract.md says what is sent. */

type Send = (problem: Error) => void

/** What a person can cause or solve: no internet, a wrong password, a blocked camera, a full phone. Never sent. */
const ORDINARY = new Set(['AbortError', 'Readable'])
const COUNTER_PROBLEMS = new Set(['camera-did-not-start', 'cannot-open-video', 'model-did-not-load', 'counting-failed'])

function worthTelling(problem: Error): boolean {
  const { name, reason, problem: kind } = problem as Error & { reason?: unknown; problem?: unknown }
  if (name === 'ApiError') return reason === 'server'
  // Without internet the first download of the model cannot work.
  if (name === 'CounterError')
    return COUNTER_PROBLEMS.has(String(kind)) && (kind !== 'model-did-not-load' || navigator.onLine)
  return !ORDINARY.has(name)
}

let sender: Promise<Send> | null = null
/** The same problem again and again, such as at every try to sync, is told once until the app is opened again. */
const told = new Set<string>()

export function report(thrown: unknown): void {
  const problem = thrown instanceof Error || thrown instanceof DOMException ? thrown : new Error(String(thrown))
  const name = `${problem.name} ${problem.message}`
  if (!sender || told.has(name) || !worthTelling(problem)) return
  told.add(name)
  // Telling about a problem must never become the next problem.
  sender.then((send) => send(problem)).catch(() => {})
}

/** Without an address, such as on a laptop and in the tests, nothing is loaded and nothing is sent. */
export function startAlerts(address: string | undefined = import.meta.env.VITE_SENTRY_DSN): void {
  if (!address) return
  told.clear()
  // The part that sends comes after the app, so it does not slow down the start.
  sender = import('./sentry.ts').then(({ createSender }) => createSender(address))
  sender.catch(() => {})
  window.addEventListener('error', (event) => event.error && report(event.error))
  window.addEventListener('unhandledrejection', (event) => report(event.reason))
}
