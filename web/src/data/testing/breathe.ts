const { setImmediate } = globalThis as unknown as { setImmediate(done: () => void): void }

/** Lets everything that is ready to run do so, without moving the timers of the test. */
export async function breathe(times = 1): Promise<void> {
  for (let i = 0; i < times; i += 1) await new Promise<void>((done) => setImmediate(done))
}
