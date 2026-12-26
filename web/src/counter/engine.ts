import type { InferenceSession } from 'onnxruntime-web'
import wasmGlueUrl from '../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url'
import wasmUrl from '../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url'
import webgpuUrl from '../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm?url'
import { ENGINE_BYTES, MODELS } from './config.ts'
import type { ModelOutput } from './decode.ts'
import { hasWebGpu } from './graphics.ts'
import { getFile, isSaved, keepOnly } from './saved-file.ts'

type Runtime = typeof import('onnxruntime-web')
type Provider = 'webgpu' | 'wasm'

export interface EngineOptions {
  /** false: use the processor and do not even ask for the graphics chip. */
  graphics: boolean
  onProgress(done: number, total: number): void
  /**
   * Told before each step on the graphics chip, with the longest time it may take, and with null after it.
   * A step that hangs cannot be stopped from in here, so whoever started this has to watch the time.
   */
  onGraphics(limit: number | null): void
}

/**
 * Longest times for the graphics chip, in milliseconds. A chip that is cut off too early costs only time, because the
 * processor finds the same hens. Still, a slow phone that works should never reach them.
 */
const LIMITS = {
  /** Asking for the chip and giving it one small sum loads nothing. It takes less than a second, or a few on a busy phone. */
  asking: 10_000,
  /**
   * The first try starts the engine and builds some dozens of small programs for the chip. That is seconds, and perhaps
   * 20 on a slow phone. A broken chip was seen to take 30 seconds for each program.
   */
  firstTry: 45_000,
  /**
   * One picture takes a second or so, and more when its size is new, because some programs are built again.
   * Beyond this even the processor of an old phone is quicker, so changing over is no loss.
   */
  picture: 30_000,
}

/** More threads than this do not help, and phones get warm. */
const MOST_THREADS = 4

async function withLimit<T>(limit: number, tell: EngineOptions['onGraphics'], work: () => Promise<T>): Promise<T> {
  tell(limit)
  try {
    return await work()
  } finally {
    tell(null)
  }
}

/** Runs the models. Works inside the worker only. */
export class Engine {
  private sessions: InferenceSession[] = []

  private constructor(
    private readonly runtime: Runtime,
    private provider: Provider,
    private files: Uint8Array[],
    private readonly onGraphics: EngineOptions['onGraphics'],
  ) {}

  /** The engine for WebGPU is twice as large, so only phones that really have it load it. */
  static async load(o: EngineOptions): Promise<Engine> {
    if (o.graphics && (await withLimit(LIMITS.asking, o.onGraphics, hasWebGpu))) {
      try {
        return await Engine.loadBuild('webgpu', 'webgpu', o)
      } catch (problem) {
        // Without internet only the other build may be on the phone.
        if (!(await isSaved(wasmUrl))) throw problem
      }
    }
    // The build for WebGPU can use the processor too. When it is on the phone already, nothing has to be loaded.
    const build = !(await isSaved(wasmUrl)) && (await isSaved(webgpuUrl)) ? 'webgpu' : 'wasm'
    return Engine.loadBuild(build, 'wasm', o)
  }

  private static async loadBuild(build: Provider, provider: Provider, o: EngineOptions): Promise<Engine> {
    const { onProgress } = o
    const engineFile = { url: build === 'webgpu' ? webgpuUrl : wasmUrl, bytes: ENGINE_BYTES[build] }
    const wanted = [engineFile, ...MODELS]
    const total = wanted.reduce((sum, f) => sum + f.bytes, 0)
    let done = 0
    const onBytes = (n: number) => onProgress((done += n), total)
    onProgress(0, total)

    const [runtime, [wasmBinary, ...models]] = await Promise.all([
      build === 'webgpu' ? import('onnxruntime-web/webgpu') : import('onnxruntime-web/wasm'),
      Promise.all(wanted.map((f) => getFile(f.url, f.bytes, onBytes))),
    ])
    runtime.env.wasm.wasmBinary = wasmBinary
    if (build === 'wasm') runtime.env.wasm.wasmPaths = { mjs: new URL(wasmGlueUrl, location.origin).href }
    runtime.env.wasm.numThreads = self.crossOriginIsolated
      ? Math.min(MOST_THREADS, navigator.hardwareConcurrency || 1)
      : 1

    const engine = new Engine(runtime, provider, models, o.onGraphics)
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
        return await withLimit(LIMITS.firstTry, this.onGraphics, async () => {
          await this.open()
          // Some phones say that they have WebGPU and then fail at the first picture.
          for (const session of this.sessions) await this.infer(session, new Float32Array(3 * 64 * 64), 64, 64)
        })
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
    if (this.provider !== 'webgpu') return infer()
    try {
      return await withLimit(LIMITS.picture, this.onGraphics, infer)
    } catch {
      await this.useProcessor()
      return infer()
    }
  }
}
