import type { InferenceSession } from 'onnxruntime-web'
import wasmGlueUrl from '../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url'
import wasmUrl from '../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url'
import webgpuUrl from '../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm?url'
import { ENGINE_BYTES, MODELS } from './config.ts'
import type { ModelOutput } from './decode.ts'
import { getFile, keepOnly } from './saved-file.ts'

type Runtime = typeof import('onnxruntime-web')
type Provider = 'webgpu' | 'wasm'

/** More threads than this do not help, and phones get warm. */
const MOST_THREADS = 4

/** The engine for WebGPU is twice as large, so only phones that really have it load it. */
async function hasWebGpu(): Promise<boolean> {
  try {
    return !!(await navigator.gpu?.requestAdapter())
  } catch {
    return false
  }
}

/** Runs the models. Works inside the worker only. */
export class Engine {
  private sessions: InferenceSession[] = []

  private constructor(
    private readonly runtime: Runtime,
    private provider: Provider,
    private files: Uint8Array[],
  ) {}

  static async load(onProgress: (done: number, total: number) => void): Promise<Engine> {
    const provider = (await hasWebGpu()) ? 'webgpu' : 'wasm'
    const engineFile = { url: provider === 'webgpu' ? webgpuUrl : wasmUrl, bytes: ENGINE_BYTES[provider] }
    const wanted = [engineFile, ...MODELS]
    const total = wanted.reduce((sum, f) => sum + f.bytes, 0)
    let done = 0
    const onBytes = (n: number) => onProgress((done += n), total)
    onProgress(0, total)

    const [runtime, [wasmBinary, ...models]] = await Promise.all([
      provider === 'webgpu' ? import('onnxruntime-web/webgpu') : import('onnxruntime-web/wasm'),
      Promise.all(wanted.map((f) => getFile(f.url, f.bytes, onBytes))),
    ])
    runtime.env.wasm.wasmBinary = wasmBinary
    if (provider === 'wasm') runtime.env.wasm.wasmPaths = { mjs: new URL(wasmGlueUrl, location.origin).href }
    runtime.env.wasm.numThreads = self.crossOriginIsolated
      ? Math.min(MOST_THREADS, navigator.hardwareConcurrency || 1)
      : 1

    const engine = new Engine(runtime, provider, models)
    await engine.start()
    runtime.env.wasm.wasmBinary = undefined
    await keepOnly(wanted.map((f) => f.url)).catch(() => {})
    return engine
  }

  private async open(): Promise<void> {
    this.sessions = []
    for (const file of this.files) {
      this.sessions.push(await this.runtime.InferenceSession.create(file, { executionProviders: [this.provider] }))
    }
  }

  private async start(): Promise<void> {
    if (this.provider === 'webgpu') {
      try {
        await this.open()
        // Some phones say that they have WebGPU and then fail at the first picture.
        for (const session of this.sessions) await this.infer(session, new Float32Array(3 * 64 * 64), 64, 64)
        return
      } catch {
        this.provider = 'wasm'
      }
    }
    await this.useProcessor()
  }

  /** The processor can always do it. After that the model files are not needed any more. */
  private async useProcessor(): Promise<void> {
    this.provider = 'wasm'
    await this.open()
    this.files = []
  }

  private async infer(session: InferenceSession, points: Float32Array, width: number, height: number) {
    const input = new this.runtime.Tensor('float32', points, [1, 3, height, width])
    const answer = await session.run({ [session.inputNames[0]!]: input })
    const output = answer[session.outputNames[0]!]!
    return { data: output.data as Float32Array, places: output.dims[2]!, width, height }
  }

  /** points: all red, then all green, then all blue, each 0 to 1. quick: with the model for sweeps, if there is one. */
  async run(points: Float32Array, width: number, height: number, quick: boolean): Promise<ModelOutput> {
    const infer = () => this.infer(this.sessions.at(quick ? -1 : 0)!, points, width, height)
    try {
      return await infer()
    } catch (problem) {
      if (this.provider !== 'webgpu') throw problem
      await this.useProcessor()
      return infer()
    }
  }
}
