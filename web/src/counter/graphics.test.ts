import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { hasWebGpu } from './graphics.ts'
import { pretendChip } from './testing/pretend-chip.ts'

const requestAdapter = vi.fn()
beforeEach(() => {
  vi.stubGlobal('GPUBufferUsage', {})
  vi.stubGlobal('GPUMapMode', {})
  vi.stubGlobal('navigator', { gpu: { requestAdapter } })
})
afterEach(() => vi.unstubAllGlobals())

it.each([
  ['works', 42, true],
  ['refuses its programs without an error', 0, false],
])('tells whether a chip can be used that %s', async (_, answer, usable) => {
  const { adapter, destroy } = pretendChip(answer)
  requestAdapter.mockResolvedValue(adapter)
  expect(await hasWebGpu()).toBe(usable)
  expect(destroy).toHaveBeenCalledOnce()
})

it('says no when there is none, or when it fails', async () => {
  requestAdapter.mockResolvedValue(null)
  expect(await hasWebGpu()).toBe(false)
  requestAdapter.mockResolvedValue({ requestDevice: () => Promise.reject(new Error('Lost')) })
  expect(await hasWebGpu()).toBe(false)
  vi.stubGlobal('navigator', {})
  expect(await hasWebGpu()).toBe(false)
})
