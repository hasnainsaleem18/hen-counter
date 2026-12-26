import { vi } from 'vitest'

/** A graphics chip that takes every call, and gives `answer` to the small sum that it is tested with. */
export function pretendChip(answer: number) {
  const destroy = vi.fn()
  const anything: unknown = new Proxy(() => {}, {
    get: (_, name) => {
      if (name === 'then') return undefined
      if (name === 'destroy') return destroy
      if (name === 'getMappedRange') return () => new Uint32Array([answer]).buffer
      return anything
    },
    apply: () => anything,
  })
  return { adapter: { requestDevice: async () => anything }, destroy }
}
