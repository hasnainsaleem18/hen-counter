import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getFile, isSaved, keepOnly } from './saved-file.ts'

const FILE = Uint8Array.from([1, 2, 3, 4, 5])
const URL_ = '/model/hens.onnx?v=1'
const full = (url: string) => new URL(url, location.origin).href

/** The part of the browser's Cache that is used here. */
function pretendCache() {
  const kept = new Map<string, Uint8Array<ArrayBuffer>>()
  const cache = {
    match: async (url: string) => (kept.has(full(url)) ? new Response(kept.get(full(url))) : undefined),
    put: vi.fn(async (url: string, response: Response) => {
      kept.set(full(url), new Uint8Array(await response.arrayBuffer()))
    }),
    delete: async (key: string | { url: string }) => kept.delete(typeof key === 'string' ? full(key) : key.url),
    keys: async () => [...kept.keys()].map((url) => ({ url })),
  }
  vi.stubGlobal('caches', { open: async () => cache })
  return { cache, kept }
}

const answer = (body: Uint8Array<ArrayBuffer> | string, status = 200) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(body, { status })),
  )

let onBytes: ReturnType<typeof vi.fn<(n: number) => void>>
beforeEach(() => (onBytes = vi.fn()))
afterEach(() => vi.unstubAllGlobals())
const told = () => onBytes.mock.calls.reduce((sum, [n]) => sum + n, 0)

describe('getting a large file', () => {
  it('loads it once, tells how far it is, and has it without internet after that', async () => {
    const { kept } = pretendCache()
    answer(FILE)
    expect(await getFile(URL_, 5, onBytes)).toEqual(FILE)
    expect(told()).toBe(5)
    expect(kept.get(full(URL_))).toEqual(FILE)
    expect(await isSaved(URL_)).toBe(true)
    expect(await isSaved('/other.wasm')).toBe(false)

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('No internet')))
    onBytes.mockClear()
    expect(await getFile(URL_, 5, onBytes)).toEqual(FILE)
    expect(told()).toBe(5)
    expect(fetch).not.toHaveBeenCalled()
  })

  it.each([
    ['only a part of it', FILE.slice(0, 3)],
    ['a web page instead', '<!doctype html><p>This page does not exist</p>'],
  ])('does not take or keep %s', async (_, body) => {
    const { cache } = pretendCache()
    answer(body)
    await expect(getFile(URL_, 5, onBytes)).rejects.toThrow()
    expect(cache.put).not.toHaveBeenCalled()
  })

  it('loads it again when what was kept is broken', async () => {
    const { kept } = pretendCache()
    kept.set(full(URL_), FILE.slice(0, 2))
    answer(FILE)
    expect(await getFile(URL_, 5, onBytes)).toEqual(FILE)
    expect(kept.get(full(URL_))).toEqual(FILE)
  })

  it('says so when it is not there', async () => {
    pretendCache()
    answer('', 404)
    await expect(getFile(URL_, 5, onBytes)).rejects.toThrow('404')
  })

  it('works when the phone keeps nothing', async () => {
    const { cache } = pretendCache()
    cache.put.mockRejectedValue(new DOMException('Full', 'QuotaExceededError'))
    answer(FILE)
    expect(await getFile(URL_, 5, onBytes)).toEqual(FILE)

    vi.stubGlobal('caches', { open: () => Promise.reject(new DOMException('No', 'SecurityError')) })
    answer(FILE)
    expect(await getFile(URL_, 5, onBytes)).toEqual(FILE)
    await expect(keepOnly([URL_])).resolves.toBeUndefined()
    expect(await isSaved(URL_)).toBe(false)
  })
})

it('throws old versions away', async () => {
  const { kept } = pretendCache()
  for (const url of ['/model/hens.onnx?v=0', URL_, '/assets/engine-old.wasm']) kept.set(full(url), FILE)
  await keepOnly([URL_])
  expect([...kept.keys()]).toEqual([full(URL_)])
})
