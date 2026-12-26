import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Engine } from './engine.ts'
import { hasWebGpu } from './graphics.ts'
import { getFile, isSaved, keepOnly } from './saved-file.ts'

/** Which build of the engine was started, and with what: "webgpu with wasm". */
const opened: string[] = []
const run = vi.fn()
const build = vi.hoisted(() => (name: string) => ({
  env: { wasm: {} },
  Tensor: class {},
  InferenceSession: {
    create: async (_: unknown, { executionProviders }: { executionProviders: string[] }) => {
      opened.push(`${name} with ${executionProviders[0]}`)
      return {
        inputNames: ['in'],
        outputNames: ['out'],
        run: () => run(executionProviders[0]) as unknown,
      }
    },
  },
}))
vi.mock('onnxruntime-web/webgpu', () => build('webgpu'))
vi.mock('onnxruntime-web/wasm', () => build('wasm'))
vi.mock('./saved-file.ts')
vi.mock('./graphics.ts')

const answer = { out: { data: new Float32Array(), dims: [1, 1, 1] } }
const never = new Promise<never>(() => {})
/** The limits that were told, null when the chip was done. */
let told: (number | null)[]
const load = (graphics = true) => Engine.load({ graphics, onProgress: () => {}, onGraphics: (ms) => told.push(ms) })
const look = (engine: Engine) => engine.run(new Float32Array(), 1, 1, false)
const settle = () => new Promise((resolve) => setTimeout(resolve))
const limit = expect.any(Number)
/** Files that are on the phone. */
const saved = (part: RegExp) => vi.mocked(isSaved).mockImplementation(async (url) => part.test(url))

beforeEach(() => {
  told = []
  opened.length = 0
  run.mockReset().mockResolvedValue(answer)
  vi.mocked(hasWebGpu).mockReset().mockResolvedValue(true)
  vi.mocked(getFile).mockReset().mockResolvedValue(new Uint8Array())
  vi.mocked(keepOnly).mockReset().mockResolvedValue()
  saved(/nothing/)
})

describe('the graphics chip', () => {
  it('has a time limit on every step, and none in between', async () => {
    const engine = await load()
    expect(told).toEqual([limit, null, limit, null])
    await look(engine)
    expect(told).toEqual([limit, null, limit, null, limit, null])
    expect(opened).toEqual(['webgpu with webgpu'])
  })

  it.each([
    ['the question whether there is one', () => vi.mocked(hasWebGpu).mockReturnValue(never), 1],
    ['the first try', () => run.mockReturnValue(never), 3],
  ])('leaves the limit running when %s gets no answer', async (_, hang, length) => {
    hang()
    void load()
    await settle()
    expect(told).toHaveLength(length)
    expect(told.at(-1)).toEqual(limit)
  })

  it('leaves the limit running when a later picture gets no answer', async () => {
    const engine = await load()
    run.mockReturnValue(never)
    void look(engine)
    await settle()
    expect(told.at(-1)).toEqual(limit)
  })

  it('is replaced by the processor when it fails, and the processor has no limit', async () => {
    const engine = await load()
    run.mockRejectedValueOnce(new Error('Device lost'))
    await look(engine)
    expect(opened).toEqual(['webgpu with webgpu', 'webgpu with wasm'])
    expect(told.at(-1)).toBeNull()
    const before = told.length
    await look(engine)
    expect(told).toHaveLength(before)
  })
})

describe('without the graphics chip', () => {
  it('uses the smaller engine when there is none', async () => {
    vi.mocked(hasWebGpu).mockResolvedValue(false)
    await load()
    expect(opened).toEqual(['wasm with wasm'])
  })

  it('does not even ask for it', async () => {
    await look(await load(false))
    expect(hasWebGpu).not.toHaveBeenCalled()
    expect(told).toEqual([])
    expect(opened).toEqual(['wasm with wasm'])
  })

  it('uses the engine that is on the phone already, so that it works without internet', async () => {
    saved(/jsep/)
    await load(false)
    expect(opened).toEqual(['webgpu with wasm'])
  })

  it('also when there is a chip, but its engine cannot be loaded', async () => {
    saved(/threaded[^/]*(?<!jsep)\.wasm/)
    vi.mocked(getFile).mockImplementation(async (url) => {
      if (url.includes('jsep')) throw new TypeError('No internet')
      return new Uint8Array()
    })
    await load()
    expect(opened).toEqual(['wasm with wasm'])

    saved(/nothing/)
    await expect(load()).rejects.toThrow('No internet')
  })
})
